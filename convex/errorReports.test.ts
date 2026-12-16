import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { internal } from "./_generated/api";
import { EMAIL_EVERY_MS, MAX, fingerprint } from "./errorReports";

const modules = import.meta.glob("./**/*.ts");
const report = {
  message: "Cannot read properties of undefined (reading 'name')",
  stack: "TypeError: x\n    at render (app.js:10:5)",
  route: "/items",
  source: "boundary",
  userAgent: "Chrome",
  caller: "1.2.3.4",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("fingerprint", () => {
  it("treats the same error at a different line number as the same error", () => {
    expect(fingerprint("boom 12", "x\n    at f (a.js:10:5)")).toBe(fingerprint("boom 99", "x\n    at f (a.js:77:1)"));
    expect(fingerprint("boom", "x\n    at f (a.js:1:1)")).not.toBe(fingerprint("other", "x\n    at f (a.js:1:1)"));
  });
});

describe("error reports", () => {
  it("stores a report and counts repeats instead of adding rows", async () => {
    const t = convexTest(schema, modules);
    expect(await t.mutation(internal.errorReports.record, report)).toMatchObject({ stored: true, isNew: true });
    expect(await t.mutation(internal.errorReports.record, report)).toMatchObject({ stored: true, isNew: false });
    const rows = await t.run((ctx) => ctx.db.query("errorReports").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ count: 2, route: "/items", source: "boundary" });
  });

  it("cuts oversized fields and ignores an empty message", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.errorReports.record, { ...report, message: "m".repeat(5000), stack: "s".repeat(50000) });
    const [row] = await t.run((ctx) => ctx.db.query("errorReports").collect());
    expect(row.message).toHaveLength(MAX.message);
    expect(row.stack).toHaveLength(MAX.stack);
    expect(await t.mutation(internal.errorReports.record, { ...report, message: "   " })).toEqual({ stored: false });
  });

  it("emails a repeat only after the quiet period", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.errorReports.record, report);
    const first = (await t.run((ctx) => ctx.db.query("errorReports").first()))!;
    await t.mutation(internal.errorReports.record, report);
    const second = (await t.run((ctx) => ctx.db.get(first._id)))!;
    expect(second.lastEmailedAt).toBe(first.lastEmailedAt); // inside the quiet period: no new email
    vi.setSystemTime(Date.now() + EMAIL_EVERY_MS + 1000);
    await t.mutation(internal.errorReports.record, report);
    const third = (await t.run((ctx) => ctx.db.get(first._id)))!;
    expect(third.lastEmailedAt!).toBeGreaterThan(first.lastEmailedAt!);
  });

  it("limits one caller to 30 reports an hour", async () => {
    const t = convexTest(schema, modules);
    for (let i = 0; i < 30; i++) await t.mutation(internal.errorReports.record, { ...report, message: "e" + i });
    await expect(t.mutation(internal.errorReports.record, { ...report, message: "one more" })).rejects.toThrow();
    await expect(t.mutation(internal.errorReports.record, { ...report, message: "other caller", caller: "9.9.9.9" })).resolves.toBeTruthy();
  });

  it("deletes reports not seen for 30 days", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.errorReports.record, report);
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000);
    await t.mutation(internal.errorReports.record, { ...report, message: "fresh" });
    expect(await t.mutation(internal.errorReports.deleteOld, {})).toBe(1);
    const rows = await t.run((ctx) => ctx.db.query("errorReports").collect());
    expect(rows.map((r) => r.message)).toEqual(["fresh"]);
  });

  it("the HTTP route accepts a text/plain post, rejects junk and huge bodies, and answers the preflight", async () => {
    const t = convexTest(schema, modules);
    const post = (body: string) => t.fetch("/errors", { method: "POST", headers: { "Content-Type": "text/plain" }, body });
    expect((await post(JSON.stringify({ message: "boom", route: "/x", source: "window" }))).status).toBe(200);
    expect((await post("not json")).status).toBe(400);
    expect((await post("x".repeat(20001))).status).toBe(413);
    expect(await t.run((ctx) => ctx.db.query("errorReports").collect())).toHaveLength(1);
    expect((await t.fetch("/errors", { method: "OPTIONS" })).status).toBe(204);
  });
});

import { describe, expect, it } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { internal } from "./_generated/api";
import { expectConvexError } from "./test.setup";

const modules = import.meta.glob("./**/*.ts");
const valid = { name: "Asha", email: "Asha@Example.com ", kind: "General goods", message: "We keep parts in three bays.", caller: "1.2.3.4" };

describe("contact form", () => {
  it("stores a trimmed, lower-cased message", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.contact.submit, valid);
    const rows = await t.run((ctx) => ctx.db.query("contactMessages").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Asha", email: "asha@example.com", kind: "General goods" });
  });

  it("rejects missing name, bad email, short and over-long messages", async () => {
    const t = convexTest(schema, modules);
    await expectConvexError(t.mutation(internal.contact.submit, { ...valid, name: "  " }), /name/);
    await expectConvexError(t.mutation(internal.contact.submit, { ...valid, email: "nope" }), /valid email/);
    await expectConvexError(t.mutation(internal.contact.submit, { ...valid, message: "hi" }), /more/);
    await expectConvexError(t.mutation(internal.contact.submit, { ...valid, message: "x".repeat(4001) }), /too long/);
    expect(await t.run((ctx) => ctx.db.query("contactMessages").collect())).toHaveLength(0);
  });

  it("limits one caller to 5 messages an hour, other callers are unaffected", async () => {
    const t = convexTest(schema, modules);
    for (let i = 0; i < 5; i++) await t.mutation(internal.contact.submit, valid);
    await expectConvexError(t.mutation(internal.contact.submit, valid), /Too many requests/);
    await t.mutation(internal.contact.submit, { ...valid, caller: "5.6.7.8" });
    expect(await t.run((ctx) => ctx.db.query("contactMessages").collect())).toHaveLength(6);
  });

  it("the HTTP route accepts a valid post and ignores honeypot posts", async () => {
    const t = convexTest(schema, modules);
    const post = (body: unknown) =>
      t.fetch("/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const ok = await post({ name: "Ravi", email: "ravi@example.com", message: "A cold room with 40 pallets." });
    expect(ok.status).toBe(200);
    const bot = await post({ name: "Bot", email: "bot@example.com", message: "buy cheap stuff now", website: "http://spam" });
    expect(bot.status).toBe(200);
    const bad = await post({ name: "", email: "x", message: "" });
    expect(bad.status).toBe(400);
    const rows = await t.run((ctx) => ctx.db.query("contactMessages").collect());
    expect(rows.map((r) => r.name)).toEqual(["Ravi"]);
    const pre = await t.fetch("/contact", { method: "OPTIONS" });
    expect(pre.status).toBe(204);
  });
});

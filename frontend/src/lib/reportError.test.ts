import { describe, expect, it } from "vitest";
import { buildReport, errorEndpoint, isNoise } from "./reportError";

describe("error reporting helpers", () => {
  it("derives the HTTP endpoint from a Convex deployment URL", () => {
    expect(errorEndpoint("https://happy-owl-123.convex.cloud")).toBe("https://happy-owl-123.convex.site/errors");
    expect(errorEndpoint("http://localhost:3210")).toBeNull();
    expect(errorEndpoint("")).toBeNull();
    expect(errorEndpoint(undefined)).toBeNull();
    expect(errorEndpoint("not a url")).toBeNull();
  });

  it("keeps the path but never the query string or hash", () => {
    const r = buildReport(new Error("boom"), "window", { pathname: "/items", userAgent: "UA", release: "1.2.3" });
    expect(r).toMatchObject({ message: "boom", route: "/items", source: "window", userAgent: "UA", release: "1.2.3" });
    expect(JSON.stringify(r)).not.toMatch(/\?|#token/);
  });

  it("accepts things that are not Error objects", () => {
    expect(buildReport("plain text", "promise", { pathname: "/" }).message).toBe("plain text");
    expect(buildReport({ weird: true }, "promise", { pathname: "/" }).message).toBe("Non-error thrown");
  });

  it("ignores browser and extension noise", () => {
    expect(isNoise("ResizeObserver loop completed with undelivered notifications.")).toBe(true);
    expect(isNoise("Script error.")).toBe(true);
    expect(isNoise("x", "chrome-extension://abc/content.js")).toBe(true);
    expect(isNoise("Cannot read properties of undefined")).toBe(false);
  });
});

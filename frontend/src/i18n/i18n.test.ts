import { describe, expect, it } from "vitest";
import { en } from "./locales/en";
import { hi } from "./locales/hi";

function flatten(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

const placeholders = (s: string) => (s.match(/\{\{\s*\w+\s*\}\}/g) ?? []).map((p) => p.replace(/\s/g, "")).sort();

describe("locale files", () => {
  const e = flatten(en);
  const h = flatten(hi);

  it("hi has exactly the same keys as en", () => {
    expect(Object.keys(h).sort()).toEqual(Object.keys(e).sort());
  });

  it("no translation is empty", () => {
    for (const [k, v] of Object.entries({ ...e })) expect(v.trim(), `en.${k}`).not.toBe("");
    for (const [k, v] of Object.entries(h)) expect(v.trim(), `hi.${k}`).not.toBe("");
  });

  it("interpolation placeholders match between languages", () => {
    for (const k of Object.keys(e)) {
      expect(placeholders(h[k] ?? ""), `placeholders of ${k}`).toEqual(placeholders(e[k]));
    }
  });
});

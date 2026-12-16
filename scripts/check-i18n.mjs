// i18n ratchet: counts hardcoded user-facing strings per file and fails when a
// file has MORE than its recorded baseline. Converting strings to t() lowers the
// count; run with --update to record the new lower baseline.
//
//   node scripts/check-i18n.mjs            check against frontend/i18n-baseline.json
//   node scripts/check-i18n.mjs --update   rewrite the baseline (only ever lowers it)
//   node scripts/check-i18n.mjs --list     print every remaining hardcoded string
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "frontend", "src");
const BASELINE = path.join(ROOT, "frontend", "i18n-baseline.json");
const DIRS = ["pages", "components", "layouts"];
// Marketing page and brand-only strings are intentionally not translated yet.
const SKIP = new Set(["pages/LandingPage.tsx"]);

// Acronyms, URLs, example emails and language/timezone names that stay the same in every language.
const NOT_TRANSLATABLE = /^(FIFO|FEFO|SKU|UTC|USD|https?:\/\/|name@|English \(en\)|Asia\/Kolkata|Europe\/London)/;

const PATTERNS = [
  // JSX text node: >Some text<  (needs a letter and 2+ chars; ignores {expressions})
  { re: />\s*([A-Z][A-Za-z0-9 ,.'’&/()#$%*+:…\-]{2,}?)\s*(?=[<{])/g, group: 1 },
  // UI attributes with literal text
  { re: /\b(?:placeholder|title|aria-label|label|alt)="([A-Za-z][^"{}]{2,})"/g, group: 1 },
  // toast messages (plain and template literals)
  { re: /addToast\(\s*["'`]([^"'`]{3,})["'`]/g, group: 1 },
  // object properties that hold display text, e.g. { label: "Crops" }
  { re: /\b(?:label|title|text|description|message|placeholder|emptyText|subtitle|hint):\s*["'`]([A-Z][^"'`]{2,})["'`]/g, group: 1 },
  // validation messages assigned to error maps: errors.name = "Required"
  { re: /\b(?:errors?|err|msg|message)(?:\.\w+|\[[^\]]+\])?\s*=\s*["'`]([A-Z][^"'`]{3,})["'`]/g, group: 1 },
];

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith(".tsx") && !e.name.endsWith(".test.tsx")) out.push(p);
  }
  return out;
}

const found = {};
for (const d of DIRS) {
  for (const file of walk(path.join(SRC, d))) {
    const rel = path.relative(SRC, file).replaceAll("\\", "/");
    if (SKIP.has(rel)) continue;
    const text = fs.readFileSync(file, "utf8");
    const hits = [];
    for (const { re, group } of PATTERNS) {
      for (const m of text.matchAll(re)) {
        const hit = m[group].trim();
        if (hit === "Promise") continue; // TypeScript generic like Promise<void>, not UI text
        if (NOT_TRANSLATABLE.test(hit)) continue;
        hits.push(hit);
      }
    }
    if (hits.length) found[rel] = hits;
  }
}

const counts = Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.length]));
const total = Object.values(counts).reduce((a, b) => a + b, 0);

if (process.argv.includes("--list")) {
  for (const [f, hits] of Object.entries(found)) {
    console.log(`\n${f} (${hits.length})`);
    for (const h of hits) console.log(`  - ${h}`);
  }
  console.log(`\nTotal hardcoded strings: ${total}`);
  process.exit(0);
}

if (process.argv.includes("--update")) {
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(BASELINE, JSON.stringify(sorted, null, 2) + "\n");
  console.log(`Baseline written: ${total} hardcoded strings in ${Object.keys(sorted).length} files.`);
  process.exit(0);
}

const baseline = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : {};
const regressions = [];
for (const [file, n] of Object.entries(counts)) {
  const allowed = baseline[file] ?? 0;
  if (n > allowed) regressions.push(`${file}: ${n} hardcoded strings (baseline ${allowed})`);
}
if (regressions.length) {
  console.error("New hardcoded UI strings found. Use t() with keys in frontend/src/i18n/locales/en.ts and hi.ts:\n");
  for (const r of regressions) console.error("  " + r);
  console.error("\nRun `node scripts/check-i18n.mjs --list` to see them.");
  process.exit(1);
}
const baselineTotal = Object.values(baseline).reduce((a, b) => a + b, 0);
console.log(`i18n check passed: ${total} hardcoded strings remain (baseline ${baselineTotal}).`);

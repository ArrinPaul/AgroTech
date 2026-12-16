// usage: node shoot.mjs <round> [page ...]   (1440x900 @2x, viewport + full page)
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(path.resolve("../frontend/package.json"));
const { chromium } = require("playwright");
const [round, ...pages] = process.argv.slice(2);
const list = pages.length ? pages : ["index", "features", "about", "contact"];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const p of list) {
  await page.goto(pathToFileURL(path.resolve(`${p}.html`)).href);
  await page.screenshot({ path: `shots/${p}-v${round}.png` });
  await page.screenshot({ path: `shots/${p}-v${round}-full.png`, fullPage: true });
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  console.log(p, "height", h, overflow ? "HORIZONTAL OVERFLOW" : "");
}
await browser.close();

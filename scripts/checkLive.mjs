import { readFileSync } from "node:fs";

const { url } = JSON.parse(readFileSync("docs/evidence/release.json", "utf8"));
const page = await fetch(url);
const html = await page.text();
const ok = page.ok && html.includes("<title>TillBell</title>");
console.log(ok ? "PASS" : `FAIL: ${page.status}`);
process.exit(ok ? 0 : 1);

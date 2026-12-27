import { readFileSync } from "node:fs";

const want = ["# TillBell", "## Demo", "## What it does", "## Quickstart", "## Built at BNB Privacy Hackathon",
  "## How it works", "## Tech stack", "## Run locally", "## Contract addresses", "## Roadmap", "## License"];
const lines = readFileSync("README.md", "utf8").split(/\r?\n/);
let fenced = false;
const got = lines.filter((line) => {
  if (line.startsWith("```")) fenced = !fenced;
  return !fenced && /^#{1,2} /.test(line);
});
const ok = lines[0] === "<!-- readme-schema: R1-web-app v1 -->" && JSON.stringify(got) === JSON.stringify(want);
console.log(ok ? "PASS" : `FAIL: ${JSON.stringify(got)}`);
process.exit(ok ? 0 : 1);

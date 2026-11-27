#!/usr/bin/env node
/**
 * Secret-exposure check (acceptance test 4).
 *  1. The real NAPSTER_API_KEY value (read from .env.local, never printed) must not
 *     appear in any git-tracked/staged file or in the built client bundle (.next/static).
 *  2. No NEXT_PUBLIC_* variable may reference secrets.
 *  3. .env.local must be gitignored.
 * Exit code 0 = pass, 1 = fail. Output never includes the key.
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.error(`✗ ${msg}`);
};
const pass = (msg) => console.log(`✓ ${msg}`);

function readKey() {
  if (process.env.NAPSTER_API_KEY) return process.env.NAPSTER_API_KEY.trim();
  if (!existsSync(".env.local")) return null;
  const line = readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("NAPSTER_API_KEY="));
  return line ? line.slice("NAPSTER_API_KEY=".length).trim().replace(/^["']|["']$/g, "") : null;
}

const key = readKey();
const realKey = key && !key.startsWith("replace-with") && key.length >= 12 ? key : null;
if (!realKey) console.log("• No real NAPSTER_API_KEY found locally — value scan limited to pattern checks.");

// 3. gitignore
try {
  execSync("git check-ignore -q .env.local", { stdio: "ignore" });
  pass(".env.local is gitignored");
} catch {
  fail(".env.local is NOT gitignored");
}

// 1a. tracked + staged files
const tracked = execSync("git ls-files --cached --others --exclude-standard", { encoding: "utf8" })
  .split(/\r?\n/)
  .filter(Boolean);
let trackedHits = 0;
for (const file of tracked) {
  if (!existsSync(file) || statSync(file).size > 2_000_000) continue;
  const content = readFileSync(file, "utf8");
  if (realKey && content.includes(realKey)) {
    trackedHits += 1;
    fail(`API key value found in non-ignored file: ${file}`);
  }
  if (/NEXT_PUBLIC_[A-Z_]*(KEY|SECRET|TOKEN)/.test(content) && !file.endsWith("check-secrets.mjs")) {
    fail(`Suspicious NEXT_PUBLIC_ secret-like variable in ${file}`);
  }
  if (file.startsWith(".env") && file !== ".env.example") fail(`Env file is not ignored: ${file}`);
}
if (!trackedHits) pass(`No API key value in ${tracked.length} git-visible files`);

// 1b. client bundle
const staticDir = path.join(".next", "static");
if (!existsSync(staticDir)) {
  console.log("• .next/static not found — run `npm run build` first for the bundle scan.");
} else {
  let files = 0;
  let hits = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|css|html|json|map)$/.test(entry.name)) {
        files += 1;
        const content = readFileSync(full, "utf8");
        if (realKey && content.includes(realKey)) {
          hits += 1;
          fail(`API key value found in client bundle: ${full}`);
        }
        if (content.includes("NAPSTER_API_KEY")) {
          hits += 1;
          fail(`NAPSTER_API_KEY reference found in client bundle: ${full}`);
        }
      }
    }
  };
  walk(staticDir);
  if (!hits) pass(`No API key value or NAPSTER_API_KEY reference in ${files} client bundle files`);
}

if (failures) {
  console.error(`\n${failures} secret check(s) FAILED`);
  process.exit(1);
}
console.log("\nSecret checks passed.");

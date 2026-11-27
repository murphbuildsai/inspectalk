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

function readEnv(name) {
  if (process.env[name]) return process.env[name].trim();
  if (!existsSync(".env.local")) return null;
  const line = readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, "") : null;
}

// Server-only secrets whose VALUES must never appear in git-visible files or the client bundle.
const SECRET_NAMES = ["NAPSTER_API_KEY", "SUPABASE_SECRET_KEY", "SITESCRIBE_IDENTITY_SECRET", "SITESCRIBE_DEMO_PASSWORD"];
const secrets = SECRET_NAMES.map((name) => [name, readEnv(name)])
  .filter(([, v]) => v && !v.startsWith("replace-with") && v.length >= 12);
const realKey = secrets.find(([n]) => n === "NAPSTER_API_KEY")?.[1] ?? null;
if (!realKey) console.log("• No real NAPSTER_API_KEY found locally — value scan limited to pattern checks.");
console.log(`• Scanning for the values of: ${secrets.map(([n]) => n).join(", ") || "(none set)"}`);
const leakedName = (content) => secrets.find(([, v]) => content.includes(v))?.[0] ?? null;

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
  const leakedInFile = leakedName(content);
  if (leakedInFile) {
    trackedHits += 1;
    fail(`${leakedInFile} value found in non-ignored file: ${file}`);
  }
  // The Supabase publishable key is public by design (RLS-protected); everything else is suspicious.
  const publicLike = content.replaceAll("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
  if (/NEXT_PUBLIC_[A-Z_]*(KEY|SECRET|TOKEN)/.test(publicLike) && !file.endsWith("check-secrets.mjs")) {
    fail(`Suspicious NEXT_PUBLIC_ secret-like variable in ${file}`);
  }
  if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(content)) fail(`Supabase secret key literal found in ${file}`);
  if (file.startsWith(".env") && file !== ".env.example") fail(`Env file is not ignored: ${file}`);
}
if (!trackedHits) pass(`No server secret values in ${tracked.length} git-visible files`);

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
        const leaked = leakedName(content);
        if (leaked) {
          hits += 1;
          fail(`${leaked} value found in client bundle: ${full}`);
        }
        for (const name of SECRET_NAMES) {
          if (content.includes(name)) {
            hits += 1;
            fail(`${name} reference found in client bundle: ${full}`);
          }
        }
      }
    }
  };
  walk(staticDir);
  if (!hits) pass(`No server secret values or secret env references in ${files} client bundle files`);
}

if (failures) {
  console.error(`\n${failures} secret check(s) FAILED`);
  process.exit(1);
}
console.log("\nSecret checks passed.");

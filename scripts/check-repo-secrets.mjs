#!/usr/bin/env node
/**
 * Before pushing the repo anywhere public: search EVERY commit (all branches) and the working tree for the
 * actual values of the server secrets in .env.local. Prints variable NAMES and match counts only, never values.
 *   node --env-file-if-exists=.env.local scripts/check-repo-secrets.mjs
 */
import { execFileSync } from "node:child_process";

const NAMES = ["NAPSTER_API_KEY", "SUPABASE_SECRET_KEY", "SITESCRIBE_IDENTITY_SECRET", "SITESCRIBE_DEMO_PASSWORD"];
const secrets = NAMES.map((name) => [name, (process.env[name] ?? "").trim()]).filter(([, v]) => v.length >= 8);
if (secrets.length === 0) {
  console.error("No secret values loaded. Run with --env-file-if-exists=.env.local.");
  process.exit(2);
}

const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
const history = git(["log", "--all", "-p", "--no-color", "--no-ext-diff"]);
const tracked = git(["ls-files"]).split("\n").filter(Boolean);
const trackedText = tracked.length ? git(["grep", "-I", "-h", "-e", ".", "--", ...tracked]) : "";
const messages = git(["log", "--all", "--format=%B"]);

let failed = false;
for (const [name, value] of secrets) {
  const hits = [history, trackedText, messages].reduce((n, text) => n + text.split(value).length - 1, 0);
  console.log(`${hits === 0 ? "✓" : "✗"} ${name}: ${hits} match(es) in history, tracked files and commit messages`);
  if (hits) failed = true;
}
console.log(failed ? "\nSecret values found. Do NOT push; rewrite history first." : `\nNo secret values in ${tracked.length} tracked files or any commit.`);
process.exit(failed ? 1 : 0);

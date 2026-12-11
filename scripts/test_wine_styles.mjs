#!/usr/bin/env node
/**
 * Ensure js/wine-styles-data.js stays in sync with data-wineries.json.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const result = spawnSync(
  "python3",
  ["scripts/build_wine_styles.py", "--check"],
  { cwd: root, encoding: "utf8" }
);
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.status !== 0) {
  process.exit(result.status || 1);
}
console.log("wine styles sync test passed");

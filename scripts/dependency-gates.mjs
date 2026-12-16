#!/usr/bin/env node
// Runs every release gate for a dependency-upgrade wave and records the
// evidence used by docs/dependency-upgrades.md:
//   node scripts/dependency-gates.mjs <label> [--skip-ui] [--only lint,check-types,...] [--vsix <file>]
// Writes docs/dependency-upgrades/<label>.json and prints a Markdown summary.
// Full gate logs stay in /private/tmp/md-gates-<label>/ (not committed).
// The native UI gate needs the prerequisites in PUBLISHING_CHECKLIST.md;
// MARKDOWN_UI_TOOLS defaults to ../ProjectMind when it exists.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const label = args[0];
if (!label || label.startsWith("--")) {
  console.error("usage: node scripts/dependency-gates.mjs <label> [--skip-ui] [--only gate,gate]");
  process.exit(2);
}
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const skipUi = args.includes("--skip-ui");
const logDir = path.join("/private/tmp", `md-gates-${label}`);
fs.mkdirSync(logDir, { recursive: true });

const ANSI = /\x1b\[[0-9;]*m/g;
function run(name, command, commandArgs, env = {}) {
  const started = Date.now();
  const result = spawnSync(command, commandArgs, {
    cwd: repo,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1", ...env },
  });
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.replace(ANSI, "");
  fs.writeFileSync(path.join(logDir, `${name}.log`), output);
  return { exitCode: result.status ?? 1, seconds: Math.round((Date.now() - started) / 1000), output };
}

/** Sum every vitest "Tests  N failed | M passed | K skipped (T)" line. */
export function vitestCounts(output) {
  const totals = { runs: 0, passed: 0, failed: 0, skipped: 0 };
  for (const line of output.split("\n")) {
    if (!/^\s*Tests\s+.*\(\d+\)\s*$/.test(line)) continue;
    totals.runs += 1;
    for (const [, count, kind] of line.matchAll(/(\d+) (passed|failed|skipped|todo)/g)) {
      if (kind in totals) totals[kind] += Number(count);
    }
  }
  return totals;
}

function sizeOf(target) {
  const full = path.join(repo, target);
  if (!fs.existsSync(full)) return null;
  const stat = fs.statSync(full);
  if (!stat.isDirectory()) return stat.size;
  return fs.readdirSync(full, { recursive: true })
    .map((entry) => path.join(full, entry))
    .filter((file) => fs.statSync(file).isFile())
    .reduce((sum, file) => sum + fs.statSync(file).size, 0);
}

const gates = {};
const want = (name) => !only || only.includes(name);

if (want("lint")) {
  const r = run("lint", "yarn", ["-s", "lint"]);
  const problems = /(\d+) problems? \((\d+) errors?, (\d+) warnings?\)/.exec(r.output);
  gates.lint = { command: "yarn lint", exitCode: r.exitCode, seconds: r.seconds, errors: problems ? Number(problems[2]) : 0, warnings: problems ? Number(problems[3]) : 0 };
}
if (want("check-types")) {
  const r = run("check-types", "yarn", ["-s", "check-types"]);
  gates["check-types"] = { command: "yarn check-types", exitCode: r.exitCode, seconds: r.seconds, errors: (r.output.match(/error TS\d+/g) ?? []).length };
}
if (want("test")) {
  const r = run("test", "yarn", ["-s", "test"]);
  gates.test = { command: "yarn test", exitCode: r.exitCode, seconds: r.seconds, ...vitestCounts(r.output) };
}
if (want("test:browser")) {
  const r = run("test-browser", "yarn", ["-s", "test:browser"]);
  gates["test:browser"] = { command: "yarn test:browser", exitCode: r.exitCode, seconds: r.seconds, ...vitestCounts(r.output) };
}

let vsix = args.includes("--vsix") ? path.resolve(args[args.indexOf("--vsix") + 1]) : null;
if (vsix) {
  gates.package = { command: `reuse ${vsix}`, exitCode: fs.existsSync(vsix) ? 0 : 1, seconds: 0, bytes: { vsix: fs.existsSync(vsix) ? fs.statSync(vsix).size : null } };
} else if (want("package") || want("test:ui:release")) {
  const build = run("package", "yarn", ["-s", "package"]);
  vsix = path.join(logDir, "markdown-studio.vsix");
  const pack = build.exitCode === 0
    ? run("vsce", "npx", ["--yes", "--package=@vscode/vsce@4.1.1", "vsce", "package", "--no-dependencies", "--out", vsix])
    : { exitCode: 1, seconds: 0 };
  gates.package = {
    command: "yarn package && vsce@4.1.1 package --no-dependencies",
    exitCode: build.exitCode || pack.exitCode,
    seconds: build.seconds + pack.seconds,
    bytes: {
      vsix: pack.exitCode === 0 ? fs.statSync(vsix).size : null,
      "dist/extension.js": sizeOf("dist/extension.js"),
      "out/media/main.js": sizeOf("out/media/main.js"),
      "out/media": sizeOf("out/media"),
      "out/widgets": sizeOf("out/widgets"),
    },
  };
}

if (want("test:ui:release") && !skipUi) {
  const siblingTools = path.resolve(repo, "../ProjectMind");
  const tools = process.env.MARKDOWN_UI_TOOLS ?? (fs.existsSync(path.join(siblingTools, "node_modules/vscode-extension-tester")) ? siblingTools : undefined);
  const storage = fs.mkdtempSync("/private/tmp/md-release-");
  // Native binaries: explicit env wins, then this repo's .extest, then the sibling ProjectMind/.extest.
  const native = {};
  for (const [key, relative] of [["MARKDOWN_UI_CODE", ".extest/Visual Studio Code.app/Contents/MacOS/Code"], ["MARKDOWN_UI_DRIVER", ".extest/chromedriver-mac-x64/chromedriver"]]) {
    if (process.env[key]) continue;
    const found = [path.join(repo, relative), path.join(siblingTools, relative)].find((file) => fs.existsSync(file));
    if (found) native[key] = found;
  }
  const r = gates.package?.bytes.vsix
    ? run("test-ui-release", "yarn", ["-s", "test:ui:release"], { MARKDOWN_UI_VSIX: vsix, MARKDOWN_RELEASE_STORAGE: storage, ...native, ...(tools ? { MARKDOWN_UI_TOOLS: tools } : {}) })
    : { exitCode: 1, seconds: 0 };
  const readResult = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null);
  const main = readResult(path.join(storage, "result.json"));
  const diff = readResult(path.join(storage, "diff", "result.json"));
  gates["test:ui:release"] = {
    command: "MARKDOWN_UI_VSIX=<vsix> yarn test:ui:release",
    exitCode: r.exitCode,
    seconds: r.seconds,
    evidence: storage,
    release: main ? { tests: main.tests, failures: main.failures } : null,
    diff: diff ? { tests: diff.tests ?? diff.results?.length ?? null, failures: diff.failures ?? null } : null,
  };
}

const record = {
  label,
  commit: spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: repo, encoding: "utf8" }).stdout.trim(),
  dirty: spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: repo, encoding: "utf8" }).stdout.trim() !== "",
  node: process.version,
  date: new Date().toISOString(),
  logs: logDir,
  gates,
};
const outDir = path.join(repo, "docs/dependency-upgrades");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `${label}.json`), `${JSON.stringify(record, null, 2)}\n`);

console.log(`\n| Gate | Exit | Result |\n| --- | --- | --- |`);
for (const [name, gate] of Object.entries(gates)) {
  const { command: _c, exitCode, seconds, ...rest } = gate;
  console.log(`| ${name} | ${exitCode} | ${JSON.stringify(rest)} (${seconds}s) |`);
}
console.log(`\nWrote docs/dependency-upgrades/${label}.json; logs in ${logDir}`);
process.exitCode = Object.values(gates).some((gate) => gate.exitCode !== 0) ? 1 : 0;

#!/usr/bin/env node
// Evidence for ESLint upgrades in docs/dependency-upgrades.md: compare two snapshots to
// prove rule parity (enabled rules, options, and core rule defaults/schemas).
// node scripts/eslint-rule-snapshot.cjs <eslint-dir> <out.json>: enabled rules for src/extension.ts plus each core rule's defaults.
const path = require("path");
const [eslintDir, out] = process.argv.slice(2);
const { ESLint } = require(path.join(eslintDir, "lib/api.js"));
const { builtinRules } = require(path.join(eslintDir, "lib/unsupported-api.js"));
(async () => {
  const eslint = new ESLint({ cwd: process.cwd() });
  const config = await eslint.calculateConfigForFile("src/extension.ts");
  const enabled = {};
  for (const [name, setting] of Object.entries(config.rules).sort()) {
    const level = Array.isArray(setting) ? setting[0] : setting;
    if (level === 0 || level === "off") continue;
    enabled[name] = setting;
  }
  const core = {};
  for (const name of Object.keys(enabled).filter((n) => !n.includes("/"))) {
    const meta = builtinRules.get(name)?.meta ?? null;
    core[name] = meta && { defaultOptions: meta.defaultOptions ?? null, schema: meta.schema ?? null, deprecated: Boolean(meta.deprecated) };
  }
  const version = require(path.join(eslintDir, "package.json")).version;
  require("fs").writeFileSync(out, JSON.stringify({ eslint: version, file: "src/extension.ts", enabled, coreRuleMeta: core }, null, 2));
})();

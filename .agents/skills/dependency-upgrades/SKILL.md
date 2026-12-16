---
name: dependency-upgrades
description: Upgrade npm dependencies in vscode-markdown-editor (Vditor, toolchain, lint, widget and media runtime) in bisectable waves with no downgrades, a Markdown fidelity harness, a per-wave gate ledger and recorded holds.
tags: ["dependencies", "upgrades", "vditor", "yarn", "lockfile", "fidelity"]
---

# dependency-upgrades

Every dependency move in this repo goes through the same loop, and every move is
recorded in `docs/dependency-upgrades.md` (the ledger). Read the ledger first:
its Holds and Vditor 4 audit sections say what is blocked and why.

## The loop (one wave per commit)

1. **Guard first.** `yarn deps:check --base <ref>` (default `origin/master`)
   parses `yarn.lock` at the ref and in the working tree and fails when
   - a `package@range` resolves lower than before, or
   - a package's range was edited and its new highest selector resolves lower
     than the removed one (a pin moved to an older release), or
   - `@types/vscode` is newer than `engines.vscode`.
   Dropping an orphaned higher copy of a transitive package is not a downgrade.
   Use the pre-upgrade baseline commit as `--base` for the whole series.
2. **Move one wave**, in this order: in-range refresh (`yarn upgrade`, no range
   edits) → toolchain (Node/TypeScript/esbuild/vitest/vite/playwright) → lint
   stack → Vditor → widget runtime → media runtime libraries (one per commit).
3. **Run every gate**: `node scripts/dependency-gates.mjs <label>` runs
   `yarn lint`, `yarn check-types`, `yarn test`, `yarn test:browser`, packages
   the VSIX and runs `yarn test:ui:release` on it, then writes
   `docs/dependency-upgrades/<label>.json`. Options: `--only lint,test`,
   `--skip-ui`, `--vsix <file>` to reuse a built VSIX. The native UI gate finds
   VS Code and ChromeDriver in this repo's `.extest/` or the sibling
   `ProjectMind/.extest/`.
4. **Append the ledger row**: versions before → after, deps:check result, gate
   counts against the baseline, bundle-size delta, and anything held.

## Rules that are easy to get wrong

- **Never re-bless a fidelity golden to make a wave pass.**
  `test/markdown-fidelity.browser.test.ts` round-trips `test/fixtures/fidelity/*.md`
  through real Vditor in IR (the shipped save path), WYSIWYG and SV. Regenerate
  goldens only to inspect a diff:
  `FIDELITY_UPDATE=1 yarn test:browser test/markdown-fidelity.browser.test.ts`,
  then either fix the cause or justify each changed golden under "Golden changes".
- **Lute options live in `packages/media/src/vditor-markdown-options.ts`**, shared
  by the editor and the harness. `callout: false` keeps callouts byte-identical
  (Vditor ≥ 3.11.3 otherwise injects a title into untitled callouts on save).
- **The editor syncs the Markdown Vditor passes to `input()`**, and must not
  reserialize there (`test/media-sync-invariants.test.ts`). Vditor 4's
  `getMarkdown` turns U+00A0 into spaces before that callback, so the editor
  syncs `nbspPreserver.restore(value)` (`packages/media/src/nbsp-preservation.ts`);
  `test/vditor-input-nbsp.browser.test.ts` guards it in real Vditor.
- **Find what Vditor internals we touch with the script, not grep**:
  `node scripts/vditor-inventory.mjs <old-pkg-dir> <new-pkg-dir> --json <out>`
  on unpacked `npm pack vditor@<v>` tarballs (AST + type checker; compares
  declared types of internals).
- **The vitest family moves in lockstep.** `@vitest/browser-playwright` is pinned
  exactly; moving `vitest` alone splits `@vitest/mocker`, and the nested copy
  cannot resolve the nohoisted `vite`. Since vitest 5, `vite` is a peer: every
  workspace that runs vitest (root, core, widgets) declares it. vitest 5 writes
  attachments to `.vitest/`, which `.vscodeignore` must exclude. After a
  playwright bump run `npx playwright install chromium`.
- **`@types/vscode` follows `engines.vscode`.** Raise them together, only as a
  separately recorded decision.
- **Prove a hold, then record it** with its reason and how to unblock it (run
  the failing case and keep its output in the ledger). Packages imported by
  shipped webview code stay runtime dependencies; prove what ships with an
  esbuild metafile of `packages/media/src/main.ts`. Before working around a
  blocking dependency, check it has a live caller: jquery-confirm held jQuery 4
  for a `confirm()` wrapper nothing imported.
- **Check what ships.** `npx --package=@vscode/vsce@4.1.1 vsce ls --no-dependencies`
  must list only the bundles plus CHANGELOG, LICENSE, README and package.json;
  new root config files need a `.vscodeignore` entry.
- Out of scope for upgrade waves: TypeScript 7 (native compiler) and Vditor
  prereleases. Do not land waves during a release cut.

## CI

`.github/workflows/deps-check.yml` runs the guard on pushes and PRs that touch a
manifest or the lockfile. `.github/dependabot.yml` groups update PRs by wave and
ignores Vditor and jQuery majors and `@types/vscode`.

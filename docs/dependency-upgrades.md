# Dependency upgrade ledger

Every dependency move is recorded here, one wave per commit, so a regression
bisects to one wave. Rules:

- **No downgrades.** `yarn deps:check --base <ref>` (scripts/check-no-downgrade.mjs)
  fails when any `package@range`, or a package's highest resolved version,
  resolves lower than at the base ref, and when `@types/vscode` is newer than
  `engines.vscode`.
- **Gates per wave.** `node scripts/dependency-gates.mjs <label>` runs lint,
  check-types, test, test:browser, packaging and the native UI release suite
  and writes `docs/dependency-upgrades/<label>.json`.
- **Fidelity goldens are never re-blessed blindly.** `test/markdown-fidelity.browser.test.ts`
  round-trips `test/fixtures/fidelity/*.md` through real Vditor in IR, WYSIWYG
  and SV. A golden may change only with a row in [Golden changes](#golden-changes).
- **Holds name a reason.** A package left behind goes in [Holds](#holds).
- Out of scope here: TypeScript 7 (native compiler) and any `@types/vscode` /
  `engines.vscode` bump; each needs its own recorded decision.

## Baseline

Commit `0abdc6b` on `deps/safe-upgrades` (cut from `diff-view-overhaul` at
`72ca9b0`), Node v22.22.3, 2026-12-16. Evidence:
[`baseline.json`](dependency-upgrades/baseline.json), `yarn outdated`:
[`baseline-outdated.txt`](dependency-upgrades/baseline-outdated.txt).

| Gate | Command | Exit | Result |
| --- | --- | --- | --- |
| lint | `yarn lint` | 0 | 0 errors, 0 warnings |
| check-types | `yarn check-types` | 0 | 0 errors |
| test | `yarn test` | 0 | 895 passed, 0 failed (core 113, unit 747, widgets 35) |
| test:browser | `yarn test:browser` | 0 | 211 passed, 0 failed (20 files, incl. 28 fidelity cases) |
| package | `yarn package` + `vsce@4.1.1 package --no-dependencies` | 0 | VSIX 7,462,090 B |
| test:ui:release | `MARKDOWN_UI_VSIX=<vsix> yarn test:ui:release` | 0 | release 10/10, diff view 14/14 (VS Code 1.140, ProjectMind/.extest) |

| Bundle | Bytes |
| --- | --- |
| VSIX | 7,462,090 |
| dist/extension.js | 1,741,290 |
| out/media/main.js | 1,995,451 |
| out/media (incl. Vditor dist) | 30,042,564 |
| out/widgets | 5,266,630 |

### Fidelity defects already present on Vditor 3.11.2

The goldens record today's behaviour, including these pre-existing losses.
They are not fixed by this plan; an upgrade that changes them must still be
listed under [Golden changes](#golden-changes).

| Corpus | Mode | Behaviour on 3.11.2 |
| --- | --- | --- |
| code-html | IR (shipped save path), WYSIWYG | `&amp;` and `&lt;tag&gt;` inside a fenced code block are decoded to `&` and `<tag>` |
| tables | IR | the `\|` escape inside inline code in a cell is dropped (re-parses as an extra column); an extra blank line is added before the table |
| nbsp | SV | U+00A0 is written back as a plain space (IR and WYSIWYG keep it) |
| crlf | all | CRLF is normalised to LF |
| callouts | IR, WYSIWYG | `> > nested` becomes `>> nested` plus a trailing `>>` line |

## Waves

| Wave | Commit | Versions before → after | deps:check | Gates vs baseline | Bundle delta | Notes |
| --- | --- | --- | --- | --- | --- | --- |

## Golden changes

| Golden | Wave | Before → after | Why it is acceptable |
| --- | --- | --- | --- |

## Holds

| Package | Held at | Latest | Reason |
| --- | --- | --- | --- |

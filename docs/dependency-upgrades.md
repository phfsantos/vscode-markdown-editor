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
[`baseline-outdated.txt`](dependency-upgrades/baseline-outdated.txt); after all waves:
[`final-outdated.txt`](dependency-upgrades/final-outdated.txt) — every row in it is listed under [Holds](#holds).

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
| 1 — in-range refresh | `a5f217f` | `yarn upgrade` (no `--latest`, no range edits): 149 packages (highest resolved version) moved in range, incl. @babel/runtime-corejs3 7.29.7→7.29.20, @testing-library/jest-dom 6.9.1→6.10.0, @types/react 18.3.31→18.3.33, dompurify 3.4.11→3.5.1, jquery (media) 3.7.1→3.8.0, playwright 1.62.1→1.66.0, vite (vitest's) 8.1.3→8.4.4 | `--base 64070c4`: 0 downgrades | all exit 0; test 895/895, browser 211/211, UI 10/10 + diff 14/14 (= baseline) — [`wave1.json`](dependency-upgrades/wave1.json) | VSIX +13,541 B; dist/extension.js +35,496; out/media/main.js +2,238; out/widgets 0 (dompurify is not imported by any widget source) | vitest family held (see Holds). First run: S7 perf test timed out at 5.9 s under machine load; passed on rerun, no code change. Needs `npx playwright install chromium` after the playwright bump. |
| 2 — toolchain | `bb70e95` | Node: CI setup-node 20→22 (= .nvmrc 22), @types/node ^12/^14→^22.20.8; typescript 5.3.3→5.9.3 (root, core, media; widgets already 5.9.3); esbuild 0.27.4→0.28.2; vitest family 4.1.10→4.1.12 in lockstep (@vitest/browser-playwright pin 4.1.12); widgets vitest 1.6.1→4.1.12, @vitest/coverage-v8 + @vitest/ui 1→4.1.12, vite 5.4.21→8.4.4, @vitejs/plugin-react 4.7.0→6.3.1, vite-plugin-dts 3.9.1→5.1.2; playwright range ^1.66.0 | `--base 64070c4`: 0 downgrades | all exit 0; test 897/897 (+2 guard cases), browser 211/211, UI 10/10 + diff 14/14 — [`wave2.json`](dependency-upgrades/wave2.json) | VSIX −4,882 B vs wave 1; out/widgets −384,455 (vite 8/rolldown build; UMD global `markdownWidgets` and the export list unchanged) | TS 5.9 typed-array generics: one type-only annotation in src/diff/MarkdownDiffViewSupport.ts. deps:check package rule refined test-first: removing the only higher copy of a transitive package (vitest 1/vite 5 chain) is not a downgrade. Gap: no runtime test loads out/widgets; Wave 5 must add one. |
| 3 — lint stack | `9d06e96` | eslint 8.57.1→9.39.5 (flat config `eslint.config.mjs`, `.eslintrc.js` removed, `yarn lint` = `eslint src`); @typescript-eslint/eslint-plugin + parser 7.18.0→8.76.0 | `--base 64070c4`: 0 downgrades | all exit 0; lint 0 errors / 0 warnings over the same 73 files; test 897/897, browser 211/211, UI 10/10 + diff 14/14 — [`wave3.json`](dependency-upgrades/wave3.json) | none at runtime (lint only); the gate VSIX was +1,423 B because `eslint.config.mjs` shipped — now excluded in `.vscodeignore` (`vsce ls` shows only CHANGELOG, LICENSE, README, package.json outside bundles) | Rule set kept exactly: 63 enabled rules before ([`eslint-rules-before.json`](dependency-upgrades/eslint-rules-before.json)) vs after ([`eslint-rules-after.json`](dependency-upgrades/eslint-rules-after.json)); only drop is `@typescript-eslint/ban-types` (removed in v8), replaced by its three documented successors. ESLint 9 loosened two defaults; pinned back to ESLint 8 behaviour: `no-constant-condition` checkLoops "all", `no-inner-declarations` blockScopedFunctions "disallow". `reportUnusedDisableDirectives` kept off (ESLint 8 default). No auto-fix sweep. |
| 4a — Vditor patch | `ea17f7e` | vditor 3.11.2→3.11.3 (bundled Lute still 1.7.6) | `--base 64070c4`: 0 downgrades | all exit 0 (unit rerun after updating the pinned-version assertion); test 897/897, browser 211/211 with **all 27 goldens unchanged**, UI 10/10 + diff 14/14 — [`wave4a.json`](dependency-upgrades/wave4a.json) | VSIX +237,904 B vs wave 3; out/media +792,876 (new Vditor dist assets, e.g. wavedrom); out/media/main.js +12,995 | 3.11.3 enables Lute callout parsing by default, which rewrote saved Markdown (untitled `> [!warning]` gained a ` warning` title; IR/WYSIWYG inserted a `>` line after callout headers). Not re-blessed: the editor now sets `preview.markdown.callout: false` via the new shared `packages/media/src/vditor-markdown-options.ts`, which the fidelity harness also imports, so callouts round-trip byte-for-byte as on 3.11.2. Callout *rendering* is deferred (see follow-ups). |
| 5 — widget runtime | `60e03e5` | react + react-dom 18.3.1→19.3.1 (package peers → ^19), @types/react 18.3.33→19.3.4, @types/react-dom 18.3.7→19.3.0, recharts 2.15.4→3.11.3, @lit/react →1.0.8, @testing-library/react 14.3.1→16.3.3 (+ its peer @testing-library/dom ^10.4.2 as a widgets devDependency), jsdom 23.2.0→31.3.0, dompurify →^3.5.1 | `--base 64070c4`: 0 downgrades | all exit 0; test 897/897 (widgets 35/35), check-types:widgets 0, browser 213/213 incl. new `test/widget-runtime.browser.test.ts` (React widget mounts as a custom element in Chromium and re-renders; green on React 18 before the bump and on 19 after), UI 10/10 + diff 14/14 — [`wave5.json`](dependency-upgrades/wave5.json) | VSIX +54,191 B (compressed); shipped out/widgets/index.js 915,070→1,281,695 (+366,625, +40 %; the widget build is unminified and react-dom 19 is larger); out/widgets incl. maps +2,045,068 | React 19 types: `useRef` needs an initial value — one type-only change in KanbanWidget.tsx. recharts, @lit/react and dompurify are declared but imported by no source file (bundle-neutral); removing them is a follow-up. recharts 3 warns about its `react-is` peer — irrelevant while unused. Closes the Wave 2 gap (no runtime test of the widget package). |
| 6a — date-fns | `98bf780` | date-fns 2.30.0→4.4.0 (media) | `--base 64070c4`: 0 downgrades | all exit 0; test 899/899 (+2: new `test/upload-file-name.test.ts`, written against date-fns 2 before the bump), browser 213/213, UI 10/10 + diff 14/14 — [`wave6-date-fns.json`](dependency-upgrades/wave6-date-fns.json) | VSIX −854 B; out/media/main.js −4,064 | Only use is the pasted-file name (`format(now, "yyyyMMdd_HHmmss")`), extracted to `packages/media/src/upload-file-name.ts` so it has a test seam; behaviour unchanged (incl. replacing only the first unsafe run). |
| 6b — lodash | — (no change) | lodash already 4.18.1 = latest since Wave 1 (in range of `^4.17.21`) | n/a | n/a | 0 | Nothing to move. |
| 6c — jquery | `f964897` (hold) | jquery stays 3.8.0 (media) — 4.1.0 **held** | `--base 64070c4`: 0 downgrades | test 899/899 (no runtime change) | 0 | jquery-confirm 3.3.4 (latest; shipped via utils.ts) calls `$.trim`, removed in jQuery 4: `node scripts/check-jquery-confirm-compat.cjs` opens a dialog in jsdom under each jQuery copy — 3.8.0 renders it, 4.1.0 throws `TypeError: $.trim is not a function` and renders nothing (exit 1). |
| 6d — @testing-library in media | `f964897` (stays) | @testing-library/dom 7.31.2 and @testing-library/user-event 13.5.0 remain media runtime dependencies | same | same | 0 | esbuild metafile ([`wave6-testing-library-metafile.json`](dependency-upgrades/wave6-testing-library-metafile.json)): both ship in out/media/main.js — 71 modules, 82,810 B — imported by utils.ts and fix-table-ir.ts (`user-event/dist/keyboard`). Condition for moving them out is not met. |
| 4c — Vditor major | `d38a522` | vditor 3.11.3→4.0.1 (stable; no `-alpha` in yarn.lock; bundled Lute still 1.7.6). Landed after waves 5–6 because the NBSP break needed a user decision. | `--base 64070c4`: 0 downgrades | all exit 0; test 906/906 (+7: NbspPreserver unit cases + sync invariants), browser 215/215 (+2 GHSA-x2mx-f527-mxr9 cases), UI 10/10 + diff 14/14 — [`wave4c.json`](dependency-upgrades/wave4c.json) | vs wave 6a: VSIX +5,107 B; out/media −12,179; out/media/main.js −5,117 | Audit breaks fixed test-first: A1 NBSP via `NbspPreserver` (preserve chosen by the user), A4 XSS regression test, A5 `inlineMath: true` pinned. 10 SV/WYSIWYG goldens changed, each justified under Golden changes; no IR (shipped) golden changed. Pinned-version assertions updated in vditor-synchronization.browser.test.ts and vditor-custom-block-roundtrip.test.ts. |

## Follow-ups

Plan `plan-dependency-upgrade-follow-ups-after-the-vditor-4`. Same rules and
columns as [Waves](#waves); gates are compared with [Final tree vs baseline](#final-tree-vs-baseline).

| Item | Commit | Change | deps:check | Gates vs final | Bundle delta | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| F1 — webview CSP | `2525160` | Editor webview `script-src ${cspSource} 'unsafe-inline'` → `script-src 'nonce-<per-render>' ${cspSource}` (`src/app/webviewCsp.ts`); every `<script>` carries the nonce; the duplicate inline `openEmbedPreview` script removed (the bundle's `showEmbedPreview` already routes that message, and the inline copy ran second and overwrote its overlay) | `--base 64070c4`: 0 downgrades | all exit 0; test 910/910 (+4 `test/webview-html.test.ts`), browser 225/225 (+3 `test/webview-csp.browser.test.ts`: the exact policy enforced in a Chromium srcdoc frame blocks an injected `<img onerror>` and a runtime inline `<script>` and runs nonce-tagged scripts — red on the old policy; +7 `test/vditor-inline-handlers.browser.test.ts`), UI 10/10 + diff 14/14 — [`followup-csp.json`](dependency-upgrades/followup-csp.json) | VSIX −1,142 B vs final | Vditor writes three inline handlers (codeRender copy button: `onclick`/`onmouseover`; previewImage close button and backdrop: `onclick`). The CSP now blocks them, so `packages/media/src/vditor-inline-handlers.ts` restores them with capture-phase delegated listeners (installed in main.ts). Styles keep `'unsafe-inline'` (Vditor, widgets and `customCss` write inline styles). First UI run: 1 failure in VS Code's own editor-type dropdown (host menu outside the webview, empty menu text); passed on rerun of the same VSIX ([`followup-csp-ui.json`](dependency-upgrades/followup-csp-ui.json)) and in the full rerun. |
| F2 — jQuery 4 | `553b2ae` | jquery (media) 3.8.0→4.1.0; jquery-confirm 3.3.4 **removed** with its CSS, the `.jconfirm` rules in main.css, the unused `confirm()` wrapper in utils.ts and `scripts/check-jquery-confirm-compat.cjs` | `--base 64070c4`: 0 downgrades | all exit 0; test 910/910, browser 229/229 (+4 in `test/fix-table-ir.browser.test.ts`: each table-panel button reaches Vditor as its hotkey through the jQuery-delegated click — written and green on jQuery 3.8 first, red when the delegation is broken, green on 4.1), UI 10/10 + diff 14/14 — [`followup-jquery4.json`](dependency-upgrades/followup-jquery4.json) | vs F1: VSIX −40,848 B; out/media/main.js −115,987 | The hold's premise was wrong: `confirm()` in utils.ts was the only jquery-confirm caller and nothing imported it, so no dialog shipped. esbuild metafile of main.ts: the only jQuery input is `node_modules/jquery/dist-module/jquery.module.js` (4.1.0), no jquery-confirm input. Remaining jQuery uses: the fix-table-ir delegated click (tested) and `fixPanelHover`/`handleToolbarClick` in utils.ts (`.each`/`.on`, both present in jQuery 4; neither has a caller). |
| F3 — @testing-library out of media | `e0153c5` | @testing-library/dom 7.31.2 and @testing-library/user-event 13.5.0 **removed** from media runtime dependencies; the table-panel hotkeys use `packages/media/src/table-hotkeys.ts` (modifier down → key down/up → modifier up on the IR root, `event.key` + modifiers as Vditor's matchHotKey reads them; Ctrl and `+`/`_` off the Mac as before); the unused user-event import in utils.ts dropped | `--base 64070c4`: 0 downgrades after the guard fix below | all exit 0; test 913/913 (+3 guard cases), browser 234/234 (+4 `test/fix-table-ir-vditor.browser.test.ts`: in real Vditor IR, insert row / delete row / insert column / delete column buttons edit the table — green on user-event first, red with a no-op helper, green on the helper; +1 non-Mac sequence case), UI 10/10 + diff 14/14 — [`followup-testing-library.json`](dependency-upgrades/followup-testing-library.json), guard rerun [`followup-guard.json`](dependency-upgrades/followup-guard.json) | vs F2: VSIX −79,418 B; out/media/main.js −298,613 | esbuild metafile inputs of main.ts: [`followup-testing-library-inputs.json`](dependency-upgrades/followup-testing-library-inputs.json) — no `@testing-library`, `pretty-format` or `aria-query` input (was 71 modules, 82,810 B in wave 6d). **Guard fix (test-first):** removing the library orphaned its transitive `@types/node@*` (26.1.0) and `undici-types@~8.3.0`; against the series base the package rule paired that with Wave 2's deliberate `@types/node` ^22 range and reported a moved pin. `findDowngrades` now takes the base lockfile's requesters (`parseYarnLockRequesters`) and leaves out removed selectors whose every requester entry is gone too. Direct selectors and transitive ones whose requester survives are still compared (new cases), every earlier wave lockfile still passes, and a simulated jquery pin back to ^3.6.0 is still reported. |
| F4 — unused widget deps | `f91401f` | recharts 3.11.3, @lit/react 1.0.8, dompurify 3.5.1 and its @types/dompurify **removed** from packages/widgets (no source, test or config imports them; a stale `@lit/react` mention in ReactWidgetWrapper.ts's header comment corrected) | `--base 64070c4`: 0 downgrades | all exit 0; test 913/913 (widgets 35/35, check-types:widgets 0), browser 234/234 incl. `test/widget-runtime.browser.test.ts`, UI 10/10 + diff 14/14 — [`followup-widget-deps.json`](dependency-upgrades/followup-widget-deps.json) (first UI run: diff-view "decorates both panes within 500 ms" took 543 ms; passed on rerun of the same VSIX — [`followup-widget-deps-ui.json`](dependency-upgrades/followup-widget-deps-ui.json)) | VSIX 0 B; shipped out/widgets/index.js unchanged at 1,281,695 B (out/widgets +2 B: source map of the comment edit); yarn.lock −51 selectors | Bundle-neutral as Wave 5 predicted. Clears recharts 3's `react-is` peer warning. |
| F5 — fidelity defects | `c1c949d` | No dependency change. `packages/media/src/lute-serializer-fixes.ts` wraps the editor Lute's `VditorIRDOM2Md`/`VditorDOM2Md` and corrects only the HTML they read: (1) code-block text gets `&` escaped once more, cancelling the serializer's second HTML decode (IR and WYSIWYG); (2) pipes in a table cell's inline code get `\|` (IR only — WYSIWYG already escaped them); (3) a blockquote paragraph holding only U+00A0 passes through as a private-use sentinel restored in the output (off when the document already contains the sentinel). Installed in init-vditor.ts before NbspPreserver and in the fidelity harness. (4) clipboard-selection.js trims only spaces/tabs/newlines around Lute's output, so a selection's leading/trailing U+00A0 reaches the clipboard | `--base 64070c4`: 0 downgrades | all exit 0; test 914/914 (+1 install-order invariant in `test/media-sync-invariants.test.ts`), browser 245/245 (+8 `test/lute-serializer-fixes.browser.test.ts`, +1 `test/vditor-input-fidelity.browser.test.ts` — real Vditor input path, red without the fixes —, +2 `test/clipboard-nbsp.browser.test.ts`; each written and seen red first), UI 10/10 + diff 14/14 — [`followup-fidelity.json`](dependency-upgrades/followup-fidelity.json) | vs F4: VSIX +492 B; out/media/main.js +1,297 | 3 goldens changed, each closer to the source (see [Golden changes](#golden-changes)). Not fixed (outside this item's list): IR still adds a blank line before a table that follows another block; CRLF→LF; nested `> >` callouts; SV NBSP. Limit: only the save/sync serializers are corrected — Lute's re-render of a block being edited (`SpinVditorIRDOM`) is unchanged, so editing *inside* such a table cell or code block is still Lute's behaviour. |
| F6a — vitest 5 | `2f9f583` | vitest, @vitest/coverage-v8, @vitest/ui 4.1.12→5.1.2 in lockstep (root, core, widgets); `@vitest/browser-playwright` exact pin 4.1.12→5.1.2; `vite` ^8.4.4 added as a devDependency of root and core (vitest 5 moved vite from a dependency to a peer; without it test:unit/test:browser fail at startup with `Cannot find package 'vite'`; same 8.4.4 widgets already resolves) | `--base 64070c4`: 0 downgrades | all exit 0; test 914/914, browser 245/245, UI 10/10 + diff 14/14 — [`followup-vitest5.json`](dependency-upgrades/followup-vitest5.json) | none at runtime (test-only; VSIX +6 B is the manifest's devDependencies) | No test or config change needed. |
| F6b — ESLint 10 | `e0b04df` | eslint 9.39.5→10.17.0 (typescript-eslint 8.76.0 already accepts `^10`) | `--base 64070c4`: 0 downgrades | all exit 0; lint 0 errors / 0 warnings over the same files; test 914/914, browser 245/245, UI 10/10 + diff 14/14 — [`followup-eslint10.json`](dependency-upgrades/followup-eslint10.json) | none at runtime (lint only) | Rule parity: `node scripts/eslint-rule-snapshot.cjs <eslint-dir> <out>` records the enabled rules for src/extension.ts with options plus each core rule's `defaultOptions`/schema — [`eslint10-rules-before.json`](dependency-upgrades/eslint10-rules-before.json) (9.39.5) vs [`eslint10-rules-after.json`](dependency-upgrades/eslint10-rules-after.json) (10.17.0): same 65 rules, identical options. Two metadata changes: `no-shadow-restricted-names` now defaults to `reportGlobalThis: true` — pinned back to `false` in eslint.config.mjs (ESLint 8/9 behaviour); `no-invalid-regexp`'s schema adds `uniqueItems` (no options used; no effect). The hold's premise was wrong: `no-extra-semi` and `no-mixed-spaces-and-tabs` are still in ESLint 10 core (deprecated, `availableUntil: 11.0.0`), so they stay; ESLint 11 will need their `@stylistic` successors. |
| F6c — jest-dom 8 | `f940fed` | @testing-library/jest-dom (widgets, dev) 6.10.0→8.0.0 (peers vitest 5 and @testing-library/dom 10, both present) | `--base 64070c4`: 0 downgrades | all exit 0; test 914/914 (widgets 35/35), browser 245/245, UI 10/10 + diff 14/14 — [`followup-jest-dom.json`](dependency-upgrades/followup-jest-dom.json) | none (test-only) | Nothing imports it: `packages/widgets/src/test/setup.ts` is empty and no widget test uses a jest-dom matcher, so the bump cannot change a result. Removing it is a candidate follow-up. |
| F7a — foy 1, ts-node 10 | (this commit) | foy 0.2.44→1.1.2, ts-node 9.1.1→10.9.2 (foy 1 runs Foyfile.ts through the local ts-node bin) | `--base 64070c4`: 0 downgrades | all exit 0; `yarn package` (= `foy build`, incl. the Foyfile artifact assertions) and the VSIX built from it, test 914/914, browser 245/245, UI 10/10 + diff 14/14 — [`followup-foy.json`](dependency-upgrades/followup-foy.json) | VSIX −2 B (manifest) | foy 1 no longer exports `spawn`: the two `spawn('npm', ['run', …], { cwd: './packages/widgets', stdio: 'inherit' })` calls in Foyfile.ts became foy's `exec('npm run …', { same options })`. `foy watch` (long-running) was checked only by `foy -h` listing both tasks, not run. |

## Final tree vs baseline

[`final.json`](dependency-upgrades/final.json) — all gates rerun fresh on the final commit; `yarn deps:check --base 64070c4` exits 0.

| Gate | Baseline (`64070c4`) | Final |
| --- | --- | --- |
| lint | 0 errors, 0 warnings (ESLint 8) | 0 errors, 0 warnings (ESLint 9, same 63 rules + ban-types successors) |
| check-types | 0 errors (TS 5.3.3) | 0 errors (TS 5.9.3) |
| test | 895 passed | 906 passed |
| test:browser | 211 passed | 215 passed |
| test:ui:release | release 10/10, diff 14/14 | release 10/10, diff 14/14 |
| VSIX | 7,462,090 B | 7,768,612 B (+306,522: Vditor 3.11.3/4 dist assets, React 19 widget bundle) |
| out/media/main.js | 1,995,451 | 2,001,709 |
| out/widgets/index.js (shipped) | 915,070 (wave 3) | 1,281,695 |

## Vditor 4 impact audit (3.11.3 → 4.0.1)

Inventory: `node scripts/vditor-inventory.mjs <3.11.3 pkg> <4.0.1 pkg> --json docs/dependency-upgrades/vditor-inventory-3.11.3-4.0.1.json`
(TypeScript AST + type checker over packages/media/src, plus `.vditor-*`
selectors in its CSS; each hit looked up in both unpacked npm tarballs, with
declared types compared for internals). Output:
[`vditor-inventory-3.11.3-4.0.1.json`](dependency-upgrades/vditor-inventory-3.11.3-4.0.1.json)
— 90 hits: 44 present in both, 45 ours (app-created markup or our own
`vditor-*` classes: find widget, line numbers, menus, `vditor-ir__marker--post`
in wiki-link-handler.ts:417, `vditor-panel-ir` in fix-table-ir.ts:27), 1 type change.
Every row carries its verdict in the JSON; the ones that matter:

| # | Change in 4.0.1 | Our use (owner) | Verdict |
| --- | --- | --- | --- |
| A1 | `getMarkdown()` now applies `code160to32` in IR and WYSIWYG, and IR edits call `options.input(getMarkdown(vditor))` (ir/input.ts:56, ir/process.ts:55) | init-vditor.ts `input(value)` → `synchronizeVditorInput(contentSync, value)` syncs that value to the document | **BREAK → fixed in 4c** (user decision: preserve NBSP). `packages/media/src/nbsp-preservation.ts` wraps the editor's `lute.VditorIRDOM2Md` only to remember its last output (returned unchanged), and the input callback syncs `nbspPreserver.restore(value)`: the remembered text is used only when turning its U+00A0 into spaces yields exactly Vditor's value. No reserialization, nothing injected into Vditor's preview or copy paths. Tests: `test/vditor-input-nbsp.browser.test.ts` (red on 4.0.1 before the fix), `test/nbsp-preservation.test.ts`, and two AST rules in `test/media-sync-invariants.test.ts`. |
| A1 limits | Outside review (Codex, read-only) of NbspPreserver | — | No stale/mismatched substitution and nothing leaked to Vditor's preview or copy paths. Known limits, none introduced here: (a) a browser-inserted U+00A0 from typing a double space in a `white-space: nowrap` table cell is persisted — the 3.x behaviour the user chose to keep; (b) a blockquote whose only content is U+00A0 was dropped by Lute's IR serializer and (c) clipboard-selection.js trimmed a trailing U+00A0 on cut — both fixed in F5. |
| A2 | `sv.element`: `HTMLPreElement` → `HTMLTextAreaElement` (SV rewritten on a textarea) | image-uri-converter.ts:197 `ir?.element \|\| wysiwyg?.element \|\| sv?.element` | No impact: the editor is locked to IR (toolbar.ts removes edit-mode) and `ir.element` always exists, so the SV fallback is unreachable. |
| A3 | `.vditor-sv` is now the textarea; `vditor-sv__marker*` classes removed | find-replace.ts:925 selector list, line-number-renderer.ts selectors; no use of `vditor-sv__marker*` | No impact while IR-locked; SV DOM walks would find no text nodes. |
| A4 | `mediaRender` builds video/audio/iframe via DOM `setAttribute` instead of HTML interpolation (GHSA-x2mx-f527-mxr9) | Reachable: toolbar "more" → `both` opens the preview pane (`previewRender` → `mediaRender`) | Fixed by 4.0.1. `test/vditor-media-render-xss.browser.test.ts` (video + audio payloads) fails on 3.11.3 (injected `<img onerror>`) and passes on 4.0.1. Before F1 the editor webview CSP allowed `script-src 'unsafe-inline'`, so the payload was executable; F1 removes it. |
| A5 | New Lute option `inlineMath` (`preview.markdown.inlineMath`, default `true`) | vditor-markdown-options.ts | Done: `inlineMath: true` in vditor-markdown-options.ts. |
| A6 | Undo, selection, `highlightToolbarIR`, `editorCommonEvent`: `vditor[currentMode]` indexing replaced by explicit `ir`/`wysiwyg` branches; IR blur now stores `vditor.ir.range` | cursor-manager.ts (own bookmarks, no Vditor range), save-cleaning.ts (`ir.element`, `lute.VditorIRDOM2Md/HTML` — declarations unchanged) | No API change for IR; behaviour covered by browser + UI suites in 4c. |
| A7 | Public API (`getValue`, `setValue`, `insertValue`, `getSelection`, `disabled/enable`) keeps signatures; SV branches added | init-vditor.ts overrides `getValue/getHTML/setValue` | No impact. |
| A8 | CSS: `_reset.less` / `_wysiwyg.less` gain mobile toolbar classes; IR classes unchanged | main.css (38 hits), line-number-renderer.ts (10), find-replace.ts (35), cursor-manager.ts (4), save-cleaning.ts (5) | All vendor classes we use are present in 4.0.1 (inventory). Visual check via UI release screenshots in 4c. |
| A9 | `diff-visualizer.ts` (named in the plan) | No such file; the diff view lives in packages/media/src/diff/ and has 0 Vditor-internal hits | No impact. |

## Golden changes

| Golden | Wave | Before → after | Why it is acceptable |
| --- | --- | --- | --- |
| `callouts.sv.md`, `code-html.sv.md`, `math.sv.md`, `mermaid.sv.md`, `tables.sv.md`, `widgets.sv.md`, `wiki-links.sv.md` | 4c | 3.x appended an extra trailing newline (callouts also wrote `> ` for an empty quote line) → output is now byte-identical to the input file | Vditor 4 rewrote SV on a `<textarea>` and returns its value; strictly closer to the source. SV is not a shipped mode (editor is IR-locked). |
| `crlf.sv.md`, `nbsp.sv.md` | 4c | extra trailing newline dropped; CRLF→LF and U+00A0→space unchanged from 3.x | Same SV rewrite; remaining differences are pre-existing (see baseline defects). |
| `nbsp.wysiwyg.md` | 4c | U+00A0 → plain space (4 lines) | Vditor 4 `getMarkdown` applies `code160to32` in WYSIWYG. The harness reads WYSIWYG through Vditor's own getValue, and WYSIWYG is not shipped. The shipped IR path keeps NBSPs: IR goldens are unchanged and `NbspPreserver` (below) covers the input-callback sync path. |
| `code-html.ir.md`, `code-html.wysiwyg.md` | F5 | `& & <tag>` → `& &amp; &lt;tag&gt;` (line 4) | Now byte-identical to the input: the entity text authored inside the fenced block is kept (lute-serializer-fixes.ts fix 1). Fixes the baseline defect "`&amp;` and `&lt;tag&gt;` inside a fenced code block are decoded". |
| `tables.ir.md` | F5 | `` `code | pipe` `` → `` `code \| pipe` ``; first column one character wider | The escape the source had is kept, so the row no longer re-parses as an extra column (fix 2); the padding follows the longer cell. The extra blank line before the table is unchanged (still a baseline defect). |

## Holds

| Package | Held at | Latest | Reason |
| --- | --- | --- | --- |
| typescript (all workspaces) | 5.9.3 | 7.0.2 | Out of scope by plan: TypeScript 7 (native compiler) is evaluated separately. |
| @types/vscode | 1.95.0 | 1.150.0 | Follows `engines.vscode` (^1.95.0); raising either is a separate recorded decision (deps:check enforces it). |
| @types/node (root, media) | 22.20.8 | 26.6.12 | Deliberately matches the Node major in .nvmrc and CI (22), per Wave 2. |
| @babel/runtime-corejs3 (media) | 7.29.20 | 8.1.8 | Not in any wave; Babel 8 major. Follow-up (check whether shipped code still needs it). |
| @phfsantos/kanban-board (media) | 1.3.3 (exact pin) | 1.3.4 | Not in any wave; exact-pinned first-party renderer — bump with a kanban round-trip check. Follow-up. |
| @vscode/codicons | 0.0.41 | 0.0.46-24 | `latest` is a prerelease; prereleases are excluded. |
| foy, ts-node, dotenv, mime-types (root) | 0.2.44, 9.1.1, 17.4.2, 2.1.35 | 1.1.2, 10.9.2, 18.0.10, 3.0.2 | Build/runtime majors outside the plan's waves (foy drives `yarn package`; mime-types ships in the extension). Follow-up wave. |
| vitest, @vitest/coverage-v8, @vitest/* | 4.1.10 | 4.1.12 in range (5.1.2 latest) | Wave 1 only: `@vitest/browser-playwright` is exact-pinned `4.1.10`; moving vitest alone split `@vitest/mocker` and the nested copy could not resolve nohoisted `vite` (test:browser startup `ERR_MODULE_NOT_FOUND`). Released in Wave 2 (lockstep move to 4.1.12). |

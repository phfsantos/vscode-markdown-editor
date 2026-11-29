---
name: embedded-renderer-layout
description: Use when changing Markdown Studio’s dashboard, Code Playground, or other fenced-block renderer layouts, especially title and action alignment, clipping in narrow split editors, or layout rebuilt after configuration changes.
tags: ["vditor", "webview", "dashboard", "responsive", "browser-test"]
generated: 2026-11-28T16:44:50.542Z
source: agent-promoted
sourceSignal: "cand-18cd7f4164 area-guide: Working in packages/media"
---

# embedded-renderer-layout

Use when changing Markdown Studio’s dashboard, Code Playground, or other fenced-block renderer layouts, especially title and action alignment, clipping in narrow split editors, or layout rebuilt after configuration changes.

## Prerequisites

- Run from the vscode-markdown-editor root with Node.js 22 and the repository’s Yarn dependencies installed.
- Browser assertions require the Playwright Chromium build used by vitest.browser.config.ts.

## When to Use

- Align controls with the title of a rendered dashboard or Code Playground block.
- Fix clipping or overlap that appears when a rendered block is in a narrow editor pane.
- Verify layout after edit mode, settings changes, or another action rebuilds a block.

## Workflow

1. Find the renderer under `packages/media/src/renderers/builtin/` and inspect every path that builds the affected markup. In `DashboardRenderer.ts`, both `render` and `renderFromConfig` call `createHeader`. Keep the header shared when changing its layout. Dashboard rules live in `packages/media/src/main.css`. Code Playground injects its own styles from `PlaygroundRenderer.ts`.

2. Keep the title and action group in normal layout flow. Allow a long title to shrink or wrap, and let actions wrap inside the available width. Inspect the parent grid’s minimum track width if its contents still clip. When adjusting title or icon markup, preserve visible labels, accessible names, and existing action handlers. Exercise titled and untitled blocks where supported.

3. Reproduce responsive failures in Chromium using a block fixture with a fixed pane width independent of the viewport. Narrow VS Code splits can occur in a wide window. Call the public renderer entry point, measure the title and controls with `getBoundingClientRect()`, and assert alignment at a roomy width and containment at a narrow width. Where the product rebuilds markup, invoke the real action and assert the new layout. Reuse the fixture in `test/renderer-headers.browser.test.ts`.

4. Run `yarn test:browser test/renderer-headers.browser.test.ts` for these renderers. Use `yarn test:browser` and `yarn check-types` for broader coverage as appropriate. Chromium measures the rendered layout. Use the repository’s `vscode-ui-testing` skill when the claim depends on a native VS Code command, editor lifecycle, or extension host integration. Use `packages-media-src-guide` for Vditor synchronization, source mapping, clipboard behavior, and editor-level activity controls.

Evidence includes the normal-flow toolbar fix in `wr-2026-11-16-fix-overlapping-agent-activity-status-by`, real Vditor browser checks in `wr-2026-09-04-execute-plan-plan-add-browser-level-vdit`, media type-check evidence in `plan-1783469483239-j49qxq-p`, and layout regression results in `wr-2026-11-28-align-markdown-studio-dashboard-titles-a`.

## Examples

Mount Code Playground in a 240 px pane and assert that the Run, Clear, and Reset buttons stay within the block. Widen the same fixture and assert that the controls and title share a vertical center. For a dashboard titled Morning Habits, repeat the alignment assertion after clicking Edit.
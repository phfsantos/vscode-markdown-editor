/**
 * Cut/copy converts the selected IR DOM with the editor's Lute. Authored
 * U+00A0 at either end of the selection must reach the clipboard (cut then
 * paste would otherwise lose it), while Lute's own trailing newline is dropped.
 */
import { afterEach, expect, test } from "vitest";
import "vditor/dist/js/lute/lute.min.js";
import { getMarkdownClipboardText } from "../packages/media/src/clipboard-selection.js";

let host: HTMLElement | undefined;
afterEach(() => host?.remove());

function selectText(markdown: string, from: number, to: number) {
  const lute = (window as any).Lute.New();
  host = document.createElement("div");
  host.className = "vditor-ir";
  host.innerHTML = `<pre class="vditor-reset">${lute.Md2VditorIRDOM(markdown)}</pre>`;
  document.body.appendChild(host);
  const text = host.querySelector("p")!.firstChild as Text;
  const range = document.createRange();
  range.setStart(text, from);
  range.setEnd(text, to);
  return { range, vditor: { lute } };
}

test("a trailing non-breaking space survives cut/copy conversion", () => {
  const { range, vditor } = selectText("Keep  this\n", 0, 5);
  expect(range.toString()).toBe("Keep ");
  expect(getMarkdownClipboardText({ range, vditor, fallbackText: "fallback" })).toBe("Keep ");
});

test("a leading non-breaking space survives cut/copy conversion", () => {
  const { range, vditor } = selectText("a word\n", 1, 6);
  expect(range.toString()).toBe(" word");
  expect(getMarkdownClipboardText({ range, vditor, fallbackText: "fallback" })).toBe(" word");
});

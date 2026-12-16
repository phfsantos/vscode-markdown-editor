/**
 * The shipped sync path (Vditor's input callback over the IR DOM, with
 * installLuteSerializerFixes and NbspPreserver installed as in init-vditor.ts):
 * an edit in one paragraph must not rewrite constructs Lute's serializer used
 * to lose elsewhere in the document.
 */
import { afterEach, expect, test } from "vitest";
import Vditor from "vditor";
import "vditor/dist/index.css";
import "vditor/dist/js/i18n/en_US.js";
import "vditor/dist/js/lute/lute.min.js";
import { dispatchVditorInput } from "../packages/media/src/content-sync";
import { installLuteSerializerFixes } from "../packages/media/src/lute-serializer-fixes";
import { NbspPreserver } from "../packages/media/src/nbsp-preservation";
import { VDITOR_MARKDOWN_OPTIONS, VDITOR_MATH_OPTIONS } from "../packages/media/src/vditor-markdown-options";

let editor: Vditor | undefined;
let host: HTMLElement | undefined;
const sentinels: HTMLScriptElement[] = [];

afterEach(() => {
  editor?.destroy();
  host?.remove();
  sentinels.splice(0).forEach((script) => script.remove());
  editor = undefined;
});

const DOCUMENT = [
  "```html",
  "<p>&amp; &lt;tag&gt;</p>",
  "```",
  "",
  "| a        |",
  "| -------- |",
  "| `x \\| y` |",
  "",
  "> \u00a0",
  "",
  "Edit me",
  "",
].join("\n");

test("an IR edit elsewhere keeps code entities, table-code pipes and NBSP-only quotes", async () => {
  for (const id of ["vditorLuteScript", "vditorIconScript"]) {
    if (!document.getElementById(id)) {
      const script = document.createElement("script");
      script.id = id;
      document.head.appendChild(script);
      sentinels.push(script);
    }
  }
  host = document.createElement("div");
  document.body.appendChild(host);
  let resolveInput: ((markdown: string) => void) | undefined;
  const preserver = new NbspPreserver();
  await new Promise<void>((resolve) => {
    editor = new Vditor(host!, {
      after: resolve,
      cache: { enable: false },
      icon: "",
      i18n: window.VditorI18n,
      mode: "ir",
      toolbar: [],
      undoDelay: 0,
      value: DOCUMENT,
      input: (markdown: string) => resolveInput?.(preserver.restore(markdown)),
      preview: {
        hljs: { enable: false },
        math: { ...VDITOR_MATH_OPTIONS },
        markdown: { ...VDITOR_MARKDOWN_OPTIONS, codeBlockPreview: false, mathBlockPreview: false },
        theme: { current: "", path: "" },
      },
    });
  });

  // Same order as init-vditor.ts.
  installLuteSerializerFixes(editor!.vditor.lute);
  preserver.install(editor!.vditor.lute);
  const paragraph = [...editor!.vditor.ir.element.querySelectorAll("p")].find((p) => p.textContent === "Edit me");
  expect(paragraph).toBeDefined();
  const text = paragraph!.firstChild as Text;
  text.textContent = "Edit me now";
  const range = document.createRange();
  range.setStart(text, text.length);
  range.collapse(true);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);

  const synced = new Promise<string>((resolve) => { resolveInput = resolve; });
  expect(dispatchVditorInput(editor!)).toBe(true);
  const markdown = await synced;

  expect(markdown).toContain("Edit me now");
  expect(markdown).toContain("<p>&amp; &lt;tag&gt;</p>");
  expect(markdown).toContain("| `x \\| y` |");
  expect(markdown).toContain("\n> \u00a0\n");
  // Lute still adds a blank line before a table that follows another block
  // (recorded under the baseline fidelity defects); not asserted here.
});

/**
 * The editor syncs the Markdown Vditor passes to its `input` callback (never a
 * reserialization, see media-sync-invariants.test.ts). An edit anywhere must
 * not rewrite authored U+00A0 elsewhere in the document. Vditor 4 converts
 * U+00A0 to spaces in getMarkdown(); init-vditor.ts installs NbspPreserver on
 * the editor's Lute and passes the callback value through restore(), as here.
 */
import { afterEach, expect, test } from "vitest";
import Vditor from "vditor";
import "vditor/dist/index.css";
import "vditor/dist/js/i18n/en_US.js";
import "vditor/dist/js/lute/lute.min.js";
import { dispatchVditorInput } from "../packages/media/src/content-sync";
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

test("an IR edit keeps authored non-breaking spaces in the synced Markdown", async () => {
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
      value: "Price:\u00a0100 EUR\n\nEdit me\n",
      input: (markdown: string) => resolveInput?.(preserver.restore(markdown)),
      preview: {
        hljs: { enable: false },
        math: { ...VDITOR_MATH_OPTIONS },
        markdown: { ...VDITOR_MARKDOWN_OPTIONS, codeBlockPreview: false, mathBlockPreview: false },
        theme: { current: "", path: "" },
      },
    });
  });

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
  expect(markdown).toContain("Price:\u00a0100 EUR");
});

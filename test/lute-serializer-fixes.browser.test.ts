/**
 * Lute 1.7.6's DOM→Markdown serializers lose source text the editor rendered
 * correctly. installLuteSerializerFixes (installed on the editor's Lute in
 * init-vditor.ts, and in the fidelity harness) corrects the HTML they read.
 * Each case renders Markdown with Lute and must serialize back unchanged.
 */
import { describe, expect, test, vi } from "vitest";
import "vditor/dist/js/lute/lute.min.js";
import { installLuteSerializerFixes, prepareSerializerHtml } from "../packages/media/src/lute-serializer-fixes";

function fixedLute() {
  const lute = (window as any).Lute.New();
  installLuteSerializerFixes(lute);
  return lute;
}
const ir = (markdown: string) => { const lute = fixedLute(); return lute.VditorIRDOM2Md(lute.Md2VditorIRDOM(markdown)); };
const wysiwyg = (markdown: string) => { const lute = fixedLute(); return lute.VditorDOM2Md(lute.Md2VditorDOM(markdown)); };

describe("HTML entities inside fenced code", () => {
  const code = "```html\n<p>&amp; &lt;tag&gt; &copy; &#39; a&b</p>\n```\n";
  test("survive the IR serializer", () => expect(ir(code)).toBe(code));
  test("survive the WYSIWYG serializer", () => expect(wysiwyg(code)).toBe(code));
});

describe("pipes in a table cell's inline code", () => {
  const table = "| a        | b |\n| -------- | - |\n| `x \\| y` | 1 |\n";
  test("keep their \\| escape through the IR serializer", () => expect(ir(table)).toBe(table));
  test("are escaped once even when the cell already shows a backslash", () => {
    const escaped = "| a         |\n| --------- |\n| `x \\\\| y` |\n";
    expect(ir(escaped)).toBe(escaped);
  });
});

describe("a paragraph holding only non-breaking spaces", () => {
  test("keeps its blockquote through the IR serializer", () => {
    const quote = "Para\n\n> \u00a0\n\nAfter\n";
    expect(ir(quote)).toBe(quote);
  });
  test("keeps its place in a longer blockquote", () => {
    const quote = "> a\n>\n> \u00a0\u00a0\n";
    expect(ir(quote)).toBe(quote);
  });
});

test("a document that already contains the sentinel characters is left as Lute writes it", () => {
  const markdown = "Private use  text\n\n>  \n";
  const plain = (window as any).Lute.New();
  expect(ir(markdown)).toBe(plain.VditorIRDOM2Md(plain.Md2VditorIRDOM(markdown)));
});

test("the WYSIWYG serializer's own table-code escaping is left alone", () => {
  const table = "| a        | b |\n| -------- | - |\n| `x \\| y` | 1 |\n";
  const plain = (window as any).Lute.New();
  expect(wysiwyg(table)).toBe(plain.VditorDOM2Md(plain.Md2VditorDOM(table)));
});

test("a document whose only ampersand is in prose is not re-parsed on each serialize", () => {
  // The serializer runs on every keystroke; the pre-pass must stay a string check
  // unless the document has a construct it corrects.
  const lute = (window as any).Lute.New();
  const html = lute.Md2VditorIRDOM("Fish & chips, salt & vinegar.\n\nMore text.\n");
  expect(html).toContain("&amp;");
  const createElement = vi.spyOn(document, "createElement");
  try {
    expect(prepareSerializerHtml(html)).toBe(html);
    expect(createElement).not.toHaveBeenCalledWith("template");
  } finally {
    createElement.mockRestore();
  }
});

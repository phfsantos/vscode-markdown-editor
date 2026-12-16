/**
 * Corrects source text Lute 1.7.6's DOM→Markdown serializers (VditorIRDOM2Md
 * for IR, VditorDOM2Md for WYSIWYG) lose although the editor DOM shows it
 * correctly. Each fix rewrites only the HTML handed to the serializer, never
 * the editor's DOM, and touches the HTML only when the construct is present:
 *
 * - Fenced code: the serializer HTML-decodes code-block text a second time, so
 *   `&amp;` in the source came back as `&`. Escaping `&` once more in that
 *   text cancels the extra decode.
 * - Table cells (IR only; the WYSIWYG serializer already escapes them): GFM
 *   needs `\|` for a pipe inside a cell's inline code, but the IR serializer
 *   wrote a bare `|`, which re-parses as a column break.
 * - Blockquotes: a quoted paragraph holding only U+00A0 counted as empty and
 *   was dropped (with its `>` line). Its NBSPs travel through the serializer
 *   as a private-use sentinel and are put back in the output; the fix stays
 *   off when the document already contains the sentinel.
 *
 * Installed on the editor's Lute in init-vditor.ts (before NbspPreserver, so
 * it sees the corrected output) and on the fidelity harness's Lute.
 */
export interface LuteSerializers {
  VditorIRDOM2Md(html: string): string;
  VditorDOM2Md(html: string): string;
}

const INSTALLED = Symbol("lute-serializer-fixes");
const CODE_BLOCK_TEXT = "pre.vditor-ir__marker--pre > code, pre.vditor-wysiwyg__pre > code";
const TABLE_CELL_CODE = "td code, th code";
const NBSP_SENTINEL = "\uE000\uE001";
const ONLY_NBSP = /^\u00a0+$/;

function textNodesOf(element: Element): Text[] {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  return nodes;
}

/** The serializer input with every fix applied (unchanged when none applies). */
export function prepareSerializerHtml(html: string, mode: "ir" | "wysiwyg" = "ir"): string {
  const codeEntities = html.includes("&amp;") && (html.includes("vditor-ir__marker--pre") || html.includes("vditor-wysiwyg__pre"));
  const tablePipes = mode === "ir" && html.includes("<table") && html.includes("|");
  const quotedNbsp = html.includes("<blockquote") && /\u00a0|&nbsp;/.test(html) && !html.includes(NBSP_SENTINEL);
  if (!codeEntities && !tablePipes && !quotedNbsp) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  let changed = false;
  const rewrite = (selector: string, find: RegExp, replacement: string) => {
    for (const element of Array.from(template.content.querySelectorAll(selector))) {
      for (const text of textNodesOf(element)) {
        const next = text.data.replace(find, replacement);
        if (next === text.data) continue;
        text.data = next;
        changed = true;
      }
    }
  };
  if (codeEntities) rewrite(CODE_BLOCK_TEXT, /&/g, "&amp;");
  if (tablePipes) rewrite(TABLE_CELL_CODE, /\|/g, "\\|");
  if (quotedNbsp) {
    for (const paragraph of Array.from(template.content.querySelectorAll("blockquote p"))) {
      if (!ONLY_NBSP.test(paragraph.textContent ?? "")) continue;
      for (const text of textNodesOf(paragraph)) text.data = text.data.replace(/\u00a0/g, NBSP_SENTINEL);
      changed = true;
    }
  }
  return changed ? template.innerHTML : html;
}

/** The serializer output with the NBSP sentinels turned back into U+00A0. */
function restoreSerializerOutput(markdown: string, html: string, prepared: string): string {
  const inserted = !html.includes(NBSP_SENTINEL) && prepared.includes(NBSP_SENTINEL);
  return inserted ? markdown.split(NBSP_SENTINEL).join("\u00a0") : markdown;
}

export function installLuteSerializerFixes(lute: LuteSerializers & { [INSTALLED]?: true }): void {
  if (lute[INSTALLED]) return;
  const ir = lute.VditorIRDOM2Md.bind(lute);
  const wysiwyg = lute.VditorDOM2Md.bind(lute);
  lute.VditorIRDOM2Md = (html: string) => {
    const prepared = prepareSerializerHtml(html);
    return restoreSerializerOutput(ir(prepared), html, prepared);
  };
  lute.VditorDOM2Md = (html: string) => {
    const prepared = prepareSerializerHtml(html, "wysiwyg");
    return restoreSerializerOutput(wysiwyg(prepared), html, prepared);
  };
  lute[INSTALLED] = true;
}

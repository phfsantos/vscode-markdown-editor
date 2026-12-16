/**
 * Keeps authored non-breaking spaces (U+00A0) through Vditor 4's input path.
 *
 * Vditor 4 calls `options.input(getMarkdown(vditor))`, and getMarkdown now runs
 * `code160to32(lute.VditorIRDOM2Md(html))`, turning every U+00A0 in the document
 * into a plain space on each edit. The editor must sync the callback value and
 * never reserialize there (media-sync-invariants.test.ts), so instead this
 * remembers the serializer's own last output — returned to Vditor unchanged —
 * and, in the callback, substitutes it only when converting its U+00A0 to spaces
 * yields exactly the value Vditor passed. Anything else keeps the callback value.
 */

const NBSP = /\u00a0/g;
const WRAPPED = Symbol("nbsp-preserver");

interface IRSerializer {
  VditorIRDOM2Md(html: string): string;
  [WRAPPED]?: true;
}

export class NbspPreserver {
  private remembered: string | null = null;

  /** Wrap this Lute instance's IR serializer (idempotent). */
  install(lute: IRSerializer): void {
    if (lute[WRAPPED]) return;
    const serialize = lute.VditorIRDOM2Md.bind(lute);
    lute.VditorIRDOM2Md = (html: string) => {
      const markdown = serialize(html);
      this.remembered = markdown.includes("\u00a0") ? markdown : null;
      return markdown;
    };
    lute[WRAPPED] = true;
  }

  /** The Markdown to sync for a Vditor input-callback value. */
  restore(value: string): string {
    const remembered = this.remembered;
    this.remembered = null;
    if (remembered === null || value.includes("\u00a0")) return value;
    return remembered.replace(NBSP, " ") === value ? remembered : value;
  }
}

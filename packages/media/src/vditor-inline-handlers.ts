/**
 * Vditor writes three controls with inline `on*` attributes: the code-block
 * copy button (codeRender) and the image preview's close button and backdrop
 * (previewImage). The editor webview's CSP has no script-src 'unsafe-inline',
 * so those attributes never run; these delegated listeners do the same work.
 *
 * They listen in the capture phase on the document so they also take the
 * place of the copy button's `event.stopPropagation()`: the click never
 * reaches the code block's own handlers.
 */
function i18n(key: "copy" | "copied", fallback: string): string {
  return (window as any).VditorI18n?.[key] || fallback;
}

export function installVditorInlineHandlerShims(doc: Document = document): () => void {
  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const copyButton = target.closest(".vditor-copy > span");
    if (copyButton) {
      event.stopPropagation();
      const textarea = copyButton.previousElementSibling;
      if (textarea instanceof HTMLTextAreaElement) {
        textarea.select();
        doc.execCommand("copy");
        textarea.blur();
      }
      copyButton.setAttribute("aria-label", i18n("copied", "已复制"));
      return;
    }

    const preview = target.closest(".vditor-img");
    if (!preview) return;
    const closes =
      target.closest(".vditor-img__img") ||
      target.closest(".vditor-img__btn:not([data-deg])");
    if (closes) {
      preview.remove();
      doc.body.style.overflow = "";
    }
  };

  const onMouseOver = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const copyButton = target?.closest(".vditor-copy > span");
    if (copyButton) copyButton.setAttribute("aria-label", i18n("copy", "复制"));
  };

  doc.addEventListener("click", onClick, true);
  doc.addEventListener("mouseover", onMouseOver, true);
  return () => {
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("mouseover", onMouseOver, true);
  };
}

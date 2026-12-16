import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import Vditor from "vditor";
import "vditor/dist/js/i18n/en_US.js";
import { installVditorInlineHandlerShims } from "../packages/media/src/vditor-inline-handlers";

// Vditor writes three controls with inline on* attributes (code-block copy
// button, image-preview close button and backdrop). The editor webview's CSP
// blocks inline handlers, so these tests strip the attributes exactly as the
// CSP neutralises them and check that the shim gives the controls their
// behaviour back.
function neutraliseInlineHandlers(root: ParentNode) {
  root.querySelectorAll("*").forEach((el) => {
    for (const attr of [...el.attributes]) if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
  });
}

let dispose: (() => void) | undefined;
const cleanup: Element[] = [];
beforeAll(() => {
  if (!document.getElementById("vditorIconScript")) {
    const marker = document.createElement("script");
    marker.id = "vditorIconScript";
    document.head.appendChild(marker);
  }
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  cleanup.splice(0).forEach((el) => el.remove());
  document.querySelectorAll(".vditor-img").forEach((el) => el.remove());
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

function renderCodeBlock(code: string) {
  const host = document.createElement("div");
  host.innerHTML = `<pre><code>${code}</code></pre>`;
  document.body.appendChild(host);
  cleanup.push(host);
  Vditor.codeRender(host);
  neutraliseInlineHandlers(host);
  const button = host.querySelector<HTMLElement>(".vditor-copy > span");
  const textarea = host.querySelector<HTMLTextAreaElement>(".vditor-copy > textarea");
  if (!button || !textarea) throw new Error("Vditor did not render a copy control");
  return { host, button, textarea };
}

function openImagePreview() {
  const img = document.createElement("img");
  img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
  img.width = 10;
  img.height = 10;
  document.body.appendChild(img);
  cleanup.push(img);
  Vditor.previewImage(img, "en_US", "classic");
  const preview = document.querySelector<HTMLElement>(".vditor-img");
  if (!preview) throw new Error("Vditor did not open an image preview");
  neutraliseInlineHandlers(preview);
  return preview;
}

describe("Vditor inline-handler shims (CSP without 'unsafe-inline')", () => {
  it("copy button copies the code block text and reports it", () => {
    dispose = installVditorInlineHandlerShims();
    const { button, textarea } = renderCodeBlock("const a = 1;");
    const exec = vi.spyOn(document, "execCommand").mockImplementation((command) => {
      expect(document.activeElement).toBe(textarea);
      expect(textarea.selectionEnd - textarea.selectionStart).toBe("const a = 1;".length);
      return command === "copy";
    });
    button.click();
    expect(exec).toHaveBeenCalledWith("copy");
    expect(button.getAttribute("aria-label")).toBe((window as any).VditorI18n.copied);
  });

  it("copy button click does not reach the code block's ancestors", () => {
    dispose = installVditorInlineHandlerShims();
    const { host, button } = renderCodeBlock("x");
    vi.spyOn(document, "execCommand").mockReturnValue(true);
    const ancestorClick = vi.fn();
    host.addEventListener("click", ancestorClick);
    button.click();
    expect(ancestorClick).not.toHaveBeenCalled();
  });

  it("hovering the copy button resets its label to 'copy'", () => {
    dispose = installVditorInlineHandlerShims();
    const { button } = renderCodeBlock("x");
    button.setAttribute("aria-label", "stale");
    button.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(button.getAttribute("aria-label")).toBe((window as any).VditorI18n.copy);
  });

  it("image preview close button closes the preview and restores scrolling", () => {
    dispose = installVditorInlineHandlerShims();
    const preview = openImagePreview();
    const close = preview.querySelector<HTMLElement>(".vditor-img__btn:not([data-deg])");
    close!.click();
    expect(document.querySelector(".vditor-img")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("clicking the preview backdrop closes the preview", () => {
    dispose = installVditorInlineHandlerShims();
    const preview = openImagePreview();
    preview.querySelector<HTMLElement>(".vditor-img__img")!.click();
    expect(document.querySelector(".vditor-img")).toBeNull();
  });

  it("the rotate button keeps the preview open", () => {
    dispose = installVditorInlineHandlerShims();
    const preview = openImagePreview();
    preview.querySelector<HTMLElement>(".vditor-img__btn[data-deg]")!.click();
    expect(document.querySelector(".vditor-img")).not.toBeNull();
  });

  it("dispose removes the shims", () => {
    installVditorInlineHandlerShims()();
    const preview = openImagePreview();
    preview.querySelector<HTMLElement>(".vditor-img__img")!.click();
    expect(document.querySelector(".vditor-img")).not.toBeNull();
  });
});

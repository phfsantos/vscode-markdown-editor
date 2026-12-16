/**
 * Regression for GHSA-x2mx-f527-mxr9: Vditor < 4.0.1 rendered media links by
 * interpolating the (DOM-decoded) href into HTML, so a quote in the URL broke
 * out of `src` and injected markup with event handlers. The preview pane
 * (toolbar "more" → "both") runs this renderer, so the webview is exposed.
 */
import { afterEach, expect, test } from "vitest";
import Vditor from "vditor";

declare global {
  interface Window { __vditorMediaPwned?: number }
}

const host = document.createElement("div");

afterEach(() => {
  host.remove();
  host.replaceChildren();
  delete window.__vditorMediaPwned;
});

test.each([
  ["video", "https://example.com/clip\"><img src=\"x\" data-pwned=\"1\" onerror=\"window.__vditorMediaPwned=1\">.mp4"],
  ["audio", "https://example.com/song\"><img src=\"x\" data-pwned=\"1\" onerror=\"window.__vditorMediaPwned=1\">.mp3"],
] as const)("a %s link whose href breaks out of src injects no markup", async (tag, href) => {
  const link = document.createElement("a");
  link.setAttribute("href", href);
  link.textContent = "media";
  host.appendChild(link);
  document.body.appendChild(host);

  Vditor.mediaRender(host);
  // Give an injected <img onerror> a chance to fire before asserting.
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(host.querySelector("[data-pwned]")).toBeNull();
  expect(window.__vditorMediaPwned).toBeUndefined();
  const media = host.querySelector(tag);
  expect(media?.getAttribute("src")).toBe(href);
});

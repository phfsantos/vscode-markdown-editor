/**
 * Tripwire for the callout-rendering decision in docs/dependency-upgrades.md
 * (F8): the editor keeps Lute's callout parsing off (`callout: false` in
 * vditor-markdown-options.ts) because, with it on, Lute's IR round trip
 * rewrites authored callouts. These tests pin that blocker on the bundled
 * Lute. When one fails after a Vditor/Lute upgrade, the blocker is gone:
 * re-evaluate enabling callout rendering instead of updating the expectation.
 */
import { describe, expect, test } from "vitest";
import "vditor/dist/js/lute/lute.min.js";
import { VDITOR_MARKDOWN_OPTIONS } from "../packages/media/src/vditor-markdown-options";

function irRoundTrip(markdown: string, callout: boolean): string {
  const lute = (window as any).Lute.New();
  lute.SetVditorIR(true);
  lute.SetCallout(callout);
  return lute.VditorIRDOM2Md(lute.Md2VditorIRDOM(markdown));
}

test("the editor ships with callout parsing off", () => {
  expect(VDITOR_MARKDOWN_OPTIONS.callout).toBe(false);
});

describe("with callout parsing off, callouts round-trip byte for byte", () => {
  for (const source of ["> [!warning]\n> Body.\n", "> [!note] Title\n> Body.\n"]) {
    test(JSON.stringify(source), () => expect(irRoundTrip(source, false)).toBe(source));
  }
});

describe("with callout parsing on, the bundled Lute still rewrites callouts (blocker)", () => {
  test("an untitled callout gains its type as a title", () => {
    expect(irRoundTrip("> [!warning]\n> Body.\n", true)).toContain("> [!warning] warning");
  });
  test("the callout header is split from its body by an extra quote line", () => {
    expect(irRoundTrip("> [!note] Title\n> Body.\n", true)).toBe("> [!note] Title\n>\n> Body.\n");
  });
});

import { describe, expect, test } from "vitest";
import { NbspPreserver } from "../packages/media/src/nbsp-preservation";

/** Stand-in for Lute: serializes by returning the HTML it was given. */
function fakeLute() {
  const calls: string[] = [];
  return { calls, VditorIRDOM2Md(html: string) { calls.push(html); return html; } };
}

describe("NbspPreserver", () => {
  test("the wrapped serializer still returns Lute's output unchanged", () => {
    const lute = fakeLute();
    new NbspPreserver().install(lute);
    expect(lute.VditorIRDOM2Md("a\u00a0b")).toBe("a\u00a0b");
    expect(lute.calls).toEqual(["a\u00a0b"]);
  });

  test("restores the NBSPs that Vditor 4 converted after serializing the same document", () => {
    const lute = fakeLute();
    const preserver = new NbspPreserver();
    preserver.install(lute);
    lute.VditorIRDOM2Md("Price:\u00a0100\n");
    expect(preserver.restore("Price: 100\n")).toBe("Price:\u00a0100\n");
  });

  test("keeps the callback value when the last serialization was of different content", () => {
    const lute = fakeLute();
    const preserver = new NbspPreserver();
    preserver.install(lute);
    lute.VditorIRDOM2Md("copied\u00a0selection");
    expect(preserver.restore("Whole document\n")).toBe("Whole document\n");
  });

  test("uses a remembered serialization at most once", () => {
    const lute = fakeLute();
    const preserver = new NbspPreserver();
    preserver.install(lute);
    lute.VditorIRDOM2Md("a\u00a0b");
    expect(preserver.restore("a b")).toBe("a\u00a0b");
    expect(preserver.restore("a b")).toBe("a b");
  });

  test("keeps a value that already carries NBSPs (Vditor 3 behaviour)", () => {
    const lute = fakeLute();
    const preserver = new NbspPreserver();
    preserver.install(lute);
    lute.VditorIRDOM2Md("a\u00a0b");
    expect(preserver.restore("a\u00a0b")).toBe("a\u00a0b");
  });

  test("installing twice wraps the serializer once", () => {
    const lute = fakeLute();
    const preserver = new NbspPreserver();
    preserver.install(lute);
    const wrapped = lute.VditorIRDOM2Md;
    preserver.install(lute);
    expect(lute.VditorIRDOM2Md).toBe(wrapped);
  });
});

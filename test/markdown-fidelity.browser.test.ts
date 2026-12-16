/**
 * Markdown fidelity harness: every file in test/fixtures/fidelity/ is loaded
 * into real Vditor in IR, WYSIWYG and SV mode and read back; the result must
 * equal the committed golden test/fixtures/fidelity/golden/<name>.<mode>.md.
 *
 * It exists to make Vditor/Lute upgrades visible: a golden that changes is a
 * behaviour change to review and justify in docs/dependency-upgrades.md, never
 * something to re-bless blindly.
 *
 * IR reads back through the shipped save path (save-cleaning getValue over the
 * IR DOM, with the editor's installLuteSerializerFixes on the Lute instance). The extension locks the editor to IR, so WYSIWYG and SV have no
 * shipped save path; they read back through Vditor's own getValue().
 *
 * Goldens are (re)written only with FIDELITY_UPDATE=1 yarn test:browser
 * test/markdown-fidelity.browser.test.ts; a missing golden fails otherwise.
 */
import { afterEach, describe, expect, test } from "vitest";
import { commands } from "vitest/browser";
import Vditor from "vditor";
import "vditor/dist/index.css";
import "vditor/dist/js/i18n/en_US.js";
import "vditor/dist/js/lute/lute.min.js";
import { installLuteSerializerFixes } from "../packages/media/src/lute-serializer-fixes";
import { getValue as getSavedIrValue } from "../packages/media/src/save-cleaning";
import { VDITOR_MARKDOWN_OPTIONS, VDITOR_MATH_OPTIONS } from "../packages/media/src/vditor-markdown-options";

declare const __FIDELITY_UPDATE__: boolean;

type Mode = "ir" | "wysiwyg" | "sv";
const MODES: Mode[] = ["ir", "wysiwyg", "sv"];

const inputs = import.meta.glob<string>("./fixtures/fidelity/*.md", { query: "?raw", import: "default", eager: true });
const goldens = import.meta.glob<string>("./fixtures/fidelity/golden/*.md", { query: "?raw", import: "default", eager: true });

const corpus = Object.entries(inputs)
  .map(([path, markdown]) => ({ name: path.split("/").pop()!.replace(/\.md$/, ""), markdown }))
  .sort((a, b) => a.name.localeCompare(b.name));

let editor: Vditor | undefined;
let host: HTMLElement | undefined;
let sentinels: HTMLScriptElement[] = [];

afterEach(() => {
  editor?.destroy();
  host?.remove();
  sentinels.forEach((script) => script.remove());
  editor = undefined;
  host = undefined;
  sentinels = [];
});

function installBundledVditorDependencies(): HTMLScriptElement[] {
  // Lute and the i18n bundle were imported above; the sentinels stop Vditor
  // from injecting them again from its CDN.
  const added: HTMLScriptElement[] = [];
  for (const id of ["vditorLuteScript", "vditorIconScript"]) {
    if (!document.getElementById(id)) {
      const script = document.createElement("script");
      script.id = id;
      document.head.appendChild(script);
      added.push(script);
    }
  }
  return added;
}

async function roundTrip(markdown: string, mode: Mode): Promise<string> {
  sentinels = installBundledVditorDependencies();
  host = document.createElement("div");
  document.body.appendChild(host);
  const instance = await new Promise<Vditor>((resolve) => {
    const created: Vditor = new Vditor(host!, {
      after: () => resolve(created),
      cache: { enable: false },
      icon: "",
      i18n: window.VditorI18n,
      mode,
      toolbar: [],
      undoDelay: 0,
      value: markdown,
      // The shipped Lute-affecting options (shared with init-vditor.ts).
      preview: {
        hljs: { enable: false },
        math: { ...VDITOR_MATH_OPTIONS },
        markdown: {
          ...VDITOR_MARKDOWN_OPTIONS,
          // Render-only: keep the browser offline; does not affect getValue().
          codeBlockPreview: false,
          mathBlockPreview: false,
        },
        theme: { current: "", path: "" },
      },
    });
  });
  editor = instance;
  // The shipped Lute wiring (init-vditor.ts): serializer fixes on the instance's Lute.
  installLuteSerializerFixes(instance.vditor.lute);
  expect(instance.getCurrentMode()).toBe(mode);
  return mode === "ir" ? getSavedIrValue(instance.vditor) : instance.getValue();
}

describe("Markdown fidelity corpus", () => {
  test("covers every required construct", () => {
    expect(corpus.map(({ name }) => name)).toEqual([
      "callouts", "code-html", "crlf", "math", "mermaid", "nbsp", "tables", "widgets", "wiki-links",
    ]);
    expect(inputs["./fixtures/fidelity/crlf.md"]).toContain("\r\n");
    expect(inputs["./fixtures/fidelity/nbsp.md"]).toContain("\u00a0");
  });

  for (const { name, markdown } of corpus) {
    for (const mode of MODES) {
      test(`${name} round-trips in ${mode} as its golden`, async () => {
        const actual = await roundTrip(markdown, mode);
        const goldenFile = `${name}.${mode}.md`;
        if (__FIDELITY_UPDATE__) {
          await commands.writeFidelityGolden(goldenFile, actual);
          return;
        }
        const golden = goldens[`./fixtures/fidelity/golden/${goldenFile}`];
        expect(golden, `missing golden ${goldenFile}; run with FIDELITY_UPDATE=1 and review the diff`).toBeTypeOf("string");
        expect(actual).toBe(golden);
      });
    }
  }
});

declare module "vitest/browser" {
  interface BrowserCommands {
    writeFidelityGolden: (file: string, content: string) => Promise<void>;
  }
}

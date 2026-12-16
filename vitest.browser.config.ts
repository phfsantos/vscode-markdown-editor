import * as path from "node:path";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { build } from "esbuild";
import { writeFile } from "node:fs/promises";

const fidelityUpdate = process.env.FIDELITY_UPDATE === "1";
const fidelityGoldenDir = path.resolve(__dirname, "test/fixtures/fidelity/golden");

const clipboardSource = path.resolve(__dirname, "packages/media/src/clipboard-selection.js");

export default defineConfig({
  define: { __FIDELITY_UPDATE__: JSON.stringify(fidelityUpdate) },
  resolve: {
    alias: {
      vditor: path.resolve(__dirname, "packages/media/node_modules/vditor"),
    },
  },
  // Match the production bundler for this shared CommonJS source. Vite serves
  // relative source imports directly, so dependency optimization cannot convert it.
  plugins: [{
    name: "browser-clipboard-commonjs",
    enforce: "pre",
    async transform(_code, id) {
      if (id !== clipboardSource) return;
      const result = await build({
        stdin: { resolveDir: __dirname, contents: `export { getMarkdownClipboardText } from ${JSON.stringify(clipboardSource)};` },
        bundle: true,
        format: "esm",
        write: false,
        sourcemap: "inline",
      });
      return { code: result.outputFiles[0].text, map: null };
    },
  }],
  test: {
    include: ["test/**/*.browser.test.ts"],
    testTimeout: 20_000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
      commands: {
        // Writes a fidelity golden; only honoured in an explicit FIDELITY_UPDATE=1 run.
        async writeFidelityGolden(_context, file: string, content: string) {
          if (!fidelityUpdate) throw new Error("writeFidelityGolden needs FIDELITY_UPDATE=1");
          if (!/^[\w-]+\.(ir|wysiwyg|sv)\.md$/.test(file)) throw new Error(`invalid golden name ${file}`);
          await writeFile(path.join(fidelityGoldenDir, file), content, "utf8");
        },
      },
    },
  },
});

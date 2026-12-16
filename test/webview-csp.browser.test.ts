import { afterEach, describe, expect, it } from "vitest";
import { buildEditorCsp } from "../src/app/webviewCsp";

// Enforces the editor webview's real Content-Security-Policy in Chromium: the
// policy goes into a sandboxed srcdoc frame as the same <meta> tag the
// extension writes, and the frame reports which scripts actually ran.
const NONCE = "dGVzdC1ub25jZS0xMjM0NTY3OA==";

type Report = { trusted: boolean; injectedHandler: boolean; injectedScript: boolean };

let frame: HTMLIFrameElement | undefined;
afterEach(() => frame?.remove());

function runUnderPolicy(csp: string): Promise<Report> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("frame never reported")), 5000);
    const report: Report = { trusted: false, injectedHandler: false, injectedScript: false };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame?.contentWindow) return;
      const data = event.data as { kind?: string };
      if (data.kind === "trusted") report.trusted = true;
      if (data.kind === "injected-handler") report.injectedHandler = true;
      if (data.kind === "injected-script") report.injectedScript = true;
      if (data.kind === "done") {
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        resolve(report);
      }
    };
    window.addEventListener("message", onMessage);
    frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.srcdoc = `<!DOCTYPE html><html><head>
      <meta http-equiv="Content-Security-Policy" content="${csp}">
      </head><body>
      <script nonce="${NONCE}">parent.postMessage({ kind: "trusted" }, "*");</script>
      <div id="doc"></div>
      <script nonce="${NONCE}">
        // What a malicious Markdown document could get rendered into the editor.
        document.getElementById("doc").innerHTML =
          '<img src="data:image/png;base64,AAAA" onerror="parent.postMessage({ kind: \\'injected-handler\\' }, \\'*\\')">';
        var s = document.createElement("script");
        s.textContent = 'parent.postMessage({ kind: "injected-script" }, "*")';
        document.body.appendChild(s);
        setTimeout(function () { parent.postMessage({ kind: "done" }, "*"); }, 300);
      </script>
      </body></html>`;
    document.body.appendChild(frame);
  });
}

describe("editor webview CSP", () => {
  it("runs the extension's nonce-tagged scripts", async () => {
    const report = await runUnderPolicy(buildEditorCsp("https://webview.test", NONCE));
    expect(report.trusted).toBe(true);
  });

  it("blocks an inline event handler injected into the document", async () => {
    const report = await runUnderPolicy(buildEditorCsp("https://webview.test", NONCE));
    expect(report.injectedHandler).toBe(false);
  });

  it("blocks an inline script element created at runtime", async () => {
    const report = await runUnderPolicy(buildEditorCsp("https://webview.test", NONCE));
    expect(report.injectedScript).toBe(false);
  });
});

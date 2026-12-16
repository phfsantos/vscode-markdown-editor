import { describe, expect, it } from "vitest";
import * as vscode from "vscode";
import { getHtmlForWebview } from "../src/app/webviewHtml";

const cspSource = "https://webview.test";
const webview = {
  cspSource,
  asWebviewUri: (uri: vscode.Uri) => vscode.Uri.parse(`${cspSource}${uri.path}`),
} as unknown as vscode.Webview;

function render(customCss = "") {
  return getHtmlForWebview(webview, {
    extensionUri: vscode.Uri.file("/ext"),
    config: { get: (key: string) => (key === "customCss" ? customCss : undefined) } as unknown as vscode.WorkspaceConfiguration,
    fsPath: "/workspace/notes/doc.md",
  });
}

function policy(html: string): Map<string, string> {
  const content = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? "";
  return new Map(
    content.split(";").map((part) => part.trim()).filter(Boolean)
      .map((part) => [part.split(/\s+/)[0], part.slice(part.indexOf(" ") + 1)] as [string, string]),
  );
}

describe("editor webview HTML", () => {
  it("allows scripts only by source and per-render nonce, never 'unsafe-inline'", () => {
    const scriptSrc = policy(render()).get("script-src") ?? "";
    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=]{16,}'/);
    expect(scriptSrc).toContain(cspSource);
    expect(scriptSrc).not.toContain("unsafe-inline");
  });

  it("tags every script element with the policy's nonce", () => {
    const html = render();
    const nonce = /'nonce-([^']+)'/.exec(policy(html).get("script-src") ?? "")?.[1];
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    for (const tag of scripts) expect(tag).toContain(`nonce="${nonce}"`);
  });

  it("uses a different nonce on every render", () => {
    const nonceOf = (html: string) => /'nonce-([^']+)'/.exec(policy(html).get("script-src") ?? "")?.[1];
    expect(nonceOf(render())).not.toBe(nonceOf(render()));
  });

  it("ships no inline script body (bundles only)", () => {
    const inline = [...render().matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
      .filter(([, attrs, body]) => !/\bsrc=/.test(attrs) || body.trim() !== "");
    expect(inline).toEqual([]);
  });

  it("marks the preloaded Vditor icon bundle so Vditor does not re-inject it as an inline script", () => {
    // After init Vditor calls addScriptSync(icons/<icon>.js, "vditorIconScript"),
    // which injects the fetched code as inline script text unless an element
    // with that id exists; the nonce CSP would block (and report) it.
    const tag = (render().match(/<script\b[^>]*>/g) ?? []).find((t) => t.includes("/dist/js/icons/"));
    expect(tag).toContain('id="vditorIconScript"');
  });
});

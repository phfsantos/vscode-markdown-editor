import * as vscode from "vscode";
import * as NodePath from "path";
import { randomBytes } from "crypto";
import { buildEditorCsp } from "./webviewCsp";

/**
 * Panel state needed to render the editor webview's HTML shell.
 */
export interface WebviewHtmlContext {
  extensionUri: vscode.Uri;
  config: vscode.WorkspaceConfiguration;
  fsPath: string;
}

export function getHtmlForWebview(webview: vscode.Webview, ctx: WebviewHtmlContext) {
  // One unguessable nonce per render: only these script tags may run.
  const nonce = randomBytes(18).toString("base64");
  const toUri = (f: string) =>
    webview.asWebviewUri(vscode.Uri.joinPath(ctx.extensionUri, f));
  const baseHref =
    NodePath.dirname(
      webview.asWebviewUri(vscode.Uri.file(ctx.fsPath)).toString()
    ) + "/";
  const toMediaPath = (f: string) => `out/media/${f}`;
  const JsFiles = ["main.js"].map(toMediaPath).map(toUri);
  const CssFiles = ["main.css"].map(toMediaPath).map(toUri);

  // Add Vditor dependencies that need to execute before main.js
  // These set window.VditorI18n and insert SVG icons into the DOM
  const VditorDepsFiles = [
    "dist/js/i18n/en_US.js",
    "dist/js/icons/ant.js",
    "dist/js/icons/material.js",
  ]
    .map(toMediaPath)
    .map(toUri);

  // Add widget system bundle
  const widgetBundleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(ctx.extensionUri, "out", "widgets", "index.js")
  );

  // Add codicon CSS from out/sidebar (same as sidebar)
  const codiconsUri = webview.asWebviewUri(
    vscode.Uri.joinPath(ctx.extensionUri, "out", "sidebar", "codicon.css")
  );

  return `<!DOCTYPE html>
          <html lang="en" style="height: 100vh; width: 100vw; margin: 0; padding: 0; overflow: hidden;">
          <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
              <meta http-equiv="Content-Security-Policy" content="${buildEditorCsp(webview.cspSource, nonce)}">
              <base href="${baseHref}" />
              <link href="${codiconsUri}" rel="stylesheet">
              ${CssFiles.map(
                (f) => `<link href="${f}" rel="stylesheet">`
              ).join("\n")}
              <title>Markdown Studio</title>
              <style>
                  /* Inline critical styles for immediate effect */
                  html, body {
                      height: 100vh !important;
                      width: 100vw !important;
                      margin: 0 !important;
                      padding: 0 !important;
                      overflow: hidden !important;
                      position: fixed !important;
                      top: 0 !important;
                      left: 0 !important;
                      right: 0 !important;
                      bottom: 0 !important;
                  }
                  #app {
                      height: 100vh !important;
                      width: 100vw !important;
                      margin: 0 !important;
                      padding: 0 !important;
                      overflow: hidden !important;
                      position: absolute !important;
                      top: 0 !important;
                      left: 0 !important;
                      right: 0 !important;
                      bottom: 0 !important;
                  }
                  ${ctx.config.get<string>("customCss") || ""}
              </style>
          </head>
          <body style="height: 100vh; width: 100vw; margin: 0; padding: 0; overflow: hidden; position: fixed; top: 0; left: 0; right: 0; bottom: 0;">
              <div id="app" style="height: 100vh; width: 100vw; margin: 0; padding: 0; overflow: hidden; position: absolute; top: 0; left: 0; right: 0; bottom: 0;"></div>
              <!-- Load Vditor dependencies first (i18n and icons) -->
              ${VditorDepsFiles.map(
                // The icon bundle carries the id Vditor checks before re-loading
                // it as inline script text (which the nonce CSP would block).
                (f) => `<script nonce="${nonce}"${String(f).endsWith("/icons/ant.js") ? ' id="vditorIconScript"' : ""} src="${f}"></script>`
              ).join("\n")}
              <!-- Load widget system bundle -->
              <script nonce="${nonce}" src="${widgetBundleUri}"></script>
              <!-- Load main application bundle -->
              ${JsFiles.map((f) => `<script nonce="${nonce}" src="${f}"></script>`).join("\n")}

          </body>
          </html>`;
}

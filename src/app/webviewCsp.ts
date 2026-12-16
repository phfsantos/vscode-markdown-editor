/**
 * Content Security Policy for the editor webview. Kept free of the `vscode`
 * module so a browser test can enforce the exact policy in Chromium.
 *
 * Scripts run only when they come from the extension (`cspSource`) or carry
 * this render's nonce; inline event handlers and runtime-created inline
 * scripts are blocked. Styles keep 'unsafe-inline' (Vditor, widgets and the
 * user's `customCss` setting all write inline styles).
 */
export function buildEditorCsp(cspSource: string, nonce: string): string {
  return [
    "default-src 'none'",
    `style-src ${cspSource} 'unsafe-inline'`,
    `script-src 'nonce-${nonce}' ${cspSource}`,
    `img-src ${cspSource} https: data: blob:`,
    `font-src ${cspSource} data:`,
    `media-src ${cspSource} https: data:`,
    `connect-src ${cspSource} https:`,
  ].join("; ") + ";";
}

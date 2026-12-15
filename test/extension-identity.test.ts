import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import { describe, expect, test } from 'vitest';
import { EXTENSION_ID } from '../src/extensionIdentity';
import { parseExtensionNavigationUri } from '../src/navigation/MarkdownLinkTarget';
import { getOAuthRedirectUri } from '../src/services/calendar/OAuthCallbackHandler';

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const target = encodeURIComponent(vscode.Uri.file('/workspace/note.md').toString());

describe('Markdown Studio extension identity', () => {
  test('is the Pherasoft identity declared by the manifest', () => {
    expect(EXTENSION_ID).toBe('pherasoft.markdown-editor');
    expect(`${manifest.publisher}.${manifest.name}`).toBe(EXTENSION_ID);
  });

  test('OAuth redirects back to the Pherasoft URI authority', () => {
    expect(getOAuthRedirectUri()).toBe(`${vscode.env.uriScheme}://pherasoft.markdown-editor/oauth/callback`);
  });

  test('deep links address the Pherasoft authority, case-insensitively', () => {
    expect(parseExtensionNavigationUri(vscode.Uri.parse(`vscode://pherasoft.markdown-editor/open?uri=${target}&line=2`))).not.toBeNull();
    expect(parseExtensionNavigationUri(vscode.Uri.parse(`vscode://Pherasoft.markdown-editor/open?uri=${target}&line=2`))).not.toBeNull();
  });

  test('legacy phfsantos deep links are not claimed by the new extension', () => {
    expect(parseExtensionNavigationUri(vscode.Uri.parse(`vscode://phfsantos.markdown-editor/open?uri=${target}&line=2`))).toBeNull();
  });
});

import { afterEach, beforeEach, expect, test } from 'vitest';

// The webview bundle defines `global`; @testing-library's pretty-format reads it at import time.
(globalThis as any).global ??= globalThis;
const { fixTableIr } = await import('../packages/media/src/fix-table-ir');

let root: HTMLElement;

function placeCaret(node: Node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  range.collapse(true);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}

function clickAt(node: Node) {
  placeCaret(node);
  (node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement!)
    .dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

const wrapper = () => root.querySelector<HTMLElement>('#fix-table-ir-wrapper')!;

beforeEach(() => {
  const host = document.createElement('div');
  host.className = 'vditor-ir';
  host.innerHTML = '<pre class="vditor-reset" contenteditable="true"><p data-block="0">Before</p><table data-block="0"><tbody><tr><td>Cell</td></tr></tbody></table><p data-block="0">After</p></pre>';
  document.body.append(host);
  root = host.firstElementChild as HTMLElement;
  (window as any).VditorI18n = new Proxy({}, { get: (_t, key) => String(key) });
  (window as any).vditor = { vditor: { ir: { element: root } }, getCurrentMode: () => 'ir' };
  fixTableIr();
});

afterEach(() => {
  document.querySelector('.vditor-ir')?.remove();
  delete (window as any).vditor;
});

test('the table panel wrapper takes no space and cannot hold the caret outside a table', () => {
  clickAt(root.querySelector('p')!.firstChild!);
  const element = wrapper();
  expect(element).not.toBeNull();
  expect(getComputedStyle(element).display).toBe('none');
  expect(element.getBoundingClientRect().height).toBe(0);
  expect(element.getAttribute('contenteditable')).toBe('false');
  // Whitespace text inside a `pre` would render as blank editable lines.
  expect([...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE)).toBe(false);
});

test('the wrapper shows the panel for table cells and hides again elsewhere', () => {
  clickAt(root.querySelector('td')!.firstChild!);
  expect(getComputedStyle(wrapper()).display).not.toBe('none');
  expect((wrapper().firstElementChild as HTMLElement).style.display).toBe('block');
  expect(wrapper().getAttribute('contenteditable')).toBe('false');

  clickAt(root.querySelectorAll('p')[1].firstChild!);
  expect(getComputedStyle(wrapper()).display).toBe('none');
  expect((wrapper().firstElementChild as HTMLElement).style.display).toBe('none');
});

test('arrow-key navigation past the last paragraph never lands in the wrapper', () => {
  clickAt(root.querySelector('p')!.firstChild!);
  const last = root.querySelectorAll('p')[1];
  const range = document.createRange();
  range.setStart(last.firstChild!, last.textContent!.length);
  range.collapse(true);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  selection.modify('move', 'forward', 'line');
  selection.modify('move', 'forward', 'character');
  expect(wrapper().contains(selection.anchorNode)).toBe(false);
});

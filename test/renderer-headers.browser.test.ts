import { afterEach, expect, test } from 'vitest';
import '../packages/media/src/main.css';
import { DashboardRenderer } from '../packages/media/src/renderers/builtin/DashboardRenderer';
import { PlaygroundRenderer } from '../packages/media/src/renderers/builtin/PlaygroundRenderer';
import type { IRenderContext } from '../packages/media/src/renderers/types';

const context = {
  documentUri: 'file:///renderer-headers.md',
  instanceId: 'fixture',
} as IRenderContext;
const dashboard = new DashboardRenderer();
const playground = new PlaygroundRenderer();

afterEach(async () => {
  await dashboard.onDestroy(context);
  await playground.onDestroy(context);
  document.querySelectorAll('.renderer-header-fixture').forEach((fixture) => fixture.remove());
  delete window.markdownWidgets;
});

function mount(code: string, width: number): HTMLElement {
  const node = document.createElement('div');
  node.className = 'vditor-ir__node renderer-header-fixture';
  node.style.width = `${width}px`;
  const preview = document.createElement('pre');
  preview.className = 'vditor-ir__preview';
  preview.textContent = code;
  node.append(preview);
  document.body.append(node);
  return preview;
}

function expectSameRow(title: Element, controls: Element): void {
  const titleRect = title.getBoundingClientRect();
  const controlsRect = controls.getBoundingClientRect();
  expect(titleRect.right).toBeLessThan(controlsRect.left);
  expect(titleRect.top + titleRect.height / 2).toBeCloseTo(
    controlsRect.top + controlsRect.height / 2, 0,
  );
}

test('dashboard keeps the title beside the controls after toggling edit mode', async () => {
  window.markdownWidgets = {
    registerCoreWidgets() {},
    WidgetRegistry: { getInstance: () => ({}) },
  };
  const preview = mount('title: Morning Habits\nwidgets:', 720);
  await dashboard.render(preview, null, context);

  function checkHeader() {
    const title = preview.querySelector('.dashboard-title')!;
    const controls = preview.querySelector('.dashboard-toolbar')!;
    expect(title.textContent).toBe('Morning Habits');
    expectSameRow(title, controls);
  }

  checkHeader();
  preview.querySelector<HTMLButtonElement>('.dashboard-edit-toggle')!.click();
  expect(preview.querySelector('.dashboard-edit-toggle')?.textContent).toContain('Edit Mode');
  checkHeader();
});

test('dashboard fits long titles in a narrow pane and right-aligns controls without a title', async () => {
  window.markdownWidgets = {
    registerCoreWidgets() {},
    WidgetRegistry: { getInstance: () => ({}) },
  };
  const narrow = mount(`title: ${'MorningHabits'.repeat(9)}\nwidgets:`, 320);
  await dashboard.render(narrow, null, context);
  expectSameRow(narrow.querySelector('.dashboard-title')!, narrow.querySelector('.dashboard-toolbar')!);
  const header = narrow.querySelector('.dashboard-header')!;
  expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth);

  const untitled = mount('widgets:', 320);
  await dashboard.render(untitled, null, context);
  expect(untitled.querySelector('.dashboard-title')).toBeNull();
  const untitledHeader = untitled.querySelector('.dashboard-header')!.getBoundingClientRect();
  const toolbar = untitled.querySelector('.dashboard-toolbar')!.getBoundingClientRect();
  expect(untitledHeader.right - toolbar.right).toBeCloseTo(17, 0);
});

test('playground controls fit a narrow split pane and align with the title in a wide pane', async () => {
  const preview = mount('console.log("Hello");', 240);
  await playground.render(preview, null, context);
  const title = preview.querySelector('.playground-title')!;
  const controls = preview.querySelector('.playground-controls')!;
  const playgroundBounds = preview.querySelector('.code-playground-container')!.getBoundingClientRect();
  for (const button of controls.querySelectorAll('button')) {
    const bounds = button.getBoundingClientRect();
    expect(bounds.left).toBeGreaterThan(playgroundBounds.left);
    expect(bounds.right).toBeLessThan(playgroundBounds.right);
  }

  preview.parentElement!.style.width = '1100px';
  expectSameRow(title, controls);
});

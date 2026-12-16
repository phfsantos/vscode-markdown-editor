/**
 * The bundled @phfsantos/kanban-board web component, as KanbanRenderer drives
 * it: setData(data, false) loads a board, getData() must give the same data
 * back, and setData(data, true) must announce it with a `kanban-change` event
 * whose detail.data the renderer saves. Guards upgrades of the exact pin.
 */
import { afterEach, expect, test } from "vitest";
import "@phfsantos/kanban-board";

const BOARD = {
  columns: [
    { id: "todo", title: "To do", items: [{ id: "a", content: "Write <b>tests</b> & docs" }] },
    { id: "doing", title: "Doing", items: [] },
    { id: "done", title: "Done", items: [{ id: "b", content: "Ship 1.3.4" }, { id: "c", content: "Review" }] },
  ],
};

/** Text and form values across nested shadow roots (columns and items are their own elements). */
function deepText(root: Node): string {
  let text = "";
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) text += ` ${node.textContent}`;
    if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) text += ` ${node.value}`;
    if (node instanceof Element && node.shadowRoot) visit(node.shadowRoot);
    node.childNodes.forEach(visit);
  };
  visit(root);
  return text.replace(/\s+/g, " ");
}

let board: (HTMLElement & { setData(data: unknown, dispatch?: boolean): boolean; getData(): unknown }) | undefined;
afterEach(() => board?.remove());

async function mount() {
  board = document.createElement("kanban-board") as typeof board;
  document.body.appendChild(board!);
  await customElements.whenDefined("kanban-board");
  await (board as any).updateComplete;
  return board!;
}

test("setData then getData round-trips the board unchanged", async () => {
  const element = await mount();
  expect(element.setData(structuredClone(BOARD), false)).toBe(true);
  expect(element.getData()).toEqual(BOARD);
});

test("setData with dispatch announces the board in kanban-change detail.data", async () => {
  const element = await mount();
  const changed = new Promise<any>((resolve) => element.addEventListener("kanban-change", (e) => resolve((e as CustomEvent).detail), { once: true }));
  expect(element.setData(structuredClone(BOARD), true)).toBe(true);
  const detail = await changed;
  expect(detail.data).toEqual(BOARD);
});

test("invalid data is rejected and leaves the board as it was", async () => {
  const element = await mount();
  element.setData(structuredClone(BOARD), false);
  expect(element.setData({ columns: [{ id: 1 }] }, false)).toBe(false);
  expect(element.getData()).toEqual(BOARD);
});

test("the rendered board shows every column title and item", async () => {
  const element = await mount();
  element.setData(structuredClone(BOARD), false);
  await (element as any).updateComplete;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const text = deepText(element);
  for (const column of BOARD.columns) {
    expect(text).toContain(column.title);
    for (const item of column.items) expect(text).toContain(item.content.replace(/ /g, " ").split(" ")[0]);
  }
});

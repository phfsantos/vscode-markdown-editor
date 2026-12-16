import { afterEach, expect, test } from "vitest";
import { fixTableIr } from "../packages/media/src/fix-table-ir";
import { mountRealVditor } from "./helpers/realVditor";

// End to end in real Vditor (IR, the shipped mode): a table-panel button must
// actually edit the table, which proves the simulated hotkey is one Vditor
// accepts (it matches on event.key plus modifiers).

let mounted: Awaited<ReturnType<typeof mountRealVditor>> | undefined;
afterEach(() => {
  mounted?.dispose();
  mounted = undefined;
  delete (window as any).vditor;
});

const TABLE = "| a | b |\n| --- | --- |\n| 1 | 2 |\n";

async function pressPanelButton(type: string): Promise<string> {
  mounted = await mountRealVditor(TABLE);
  (window as any).vditor = mounted.editor;
  fixTableIr();
  const cell = mounted.content.querySelector("td")!;
  const range = document.createRange();
  range.setStart(cell.firstChild!, 1);
  range.collapse(true);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
  cell.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  mounted.content.querySelector<HTMLElement>(`#fix-table-ir-wrapper [data-type="${type}"]`)!.click();
  await new Promise((resolve) => setTimeout(resolve, 100));
  return mounted.editor.getValue();
}

const rows = (markdown: string) => markdown.trim().split("\n").filter((line) => line.startsWith("|"));

test("insert row below adds a body row", async () => {
  expect(rows(await pressPanelButton("insertRowB"))).toHaveLength(4);
});

test("delete row removes the body row", async () => {
  expect(rows(await pressPanelButton("deleteRow"))).toHaveLength(2);
});

test("insert column right adds a column", async () => {
  const [header] = rows(await pressPanelButton("insertColumnR"));
  expect(header.split("|").length - 2).toBe(3);
});

test("delete column removes a column", async () => {
  const [header] = rows(await pressPanelButton("deleteColumn"));
  expect(header.split("|").length - 2).toBe(1);
});

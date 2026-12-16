/**
 * Runtime smoke test for the widget package in real Chromium: a React widget
 * wrapped as a custom element mounts through react-dom/client, renders its
 * config and re-renders on interaction. Guards React/react-dom upgrades that
 * unit tests under jsdom cannot see.
 */
import { afterEach, expect, test } from "vitest";
import { registerReactWidget } from "../packages/widgets/src/core/ReactWidgetWrapper";
import { HelloWorldWidget } from "../packages/widgets/src/widgets/HelloWorldWidget";

const tagName = "fidelity-hello-widget";
registerReactWidget({ tagName, component: HelloWorldWidget } as Parameters<typeof registerReactWidget>[0]);

afterEach(() => document.body.replaceChildren());

async function until<T>(read: () => T | null | undefined, timeoutMs = 2_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

test("a React widget mounts as a custom element and re-renders on click", async () => {
  const element = document.createElement(tagName) as HTMLElement & { setConfig(config: object): void };
  document.body.appendChild(element);
  element.setConfig({ id: "w-1", type: "hello-world", title: "Runtime smoke" });

  const heading = await until(() => element.querySelector("h3") ?? element.shadowRoot?.querySelector("h3"));
  expect(heading.textContent).toBe("Runtime smoke");

  const root = heading.getRootNode() as ParentNode;
  const button = root.querySelector<HTMLButtonElement>("button.widget-button")!;
  expect(button.textContent).toBe("Clicked 0 times");
  button.click();
  await until(() => button.textContent === "Clicked 1 times");
});

/**
 * Simulates a Vditor table hotkey (⌘/Ctrl, optionally with Shift, plus one
 * key) on the IR root, the way a user's keystrokes arrive: modifiers go down,
 * the key goes down and up, modifiers come up. Vditor's matchHotKey reads
 * `event.key` and the modifier flags; `code` is filled in for completeness.
 * Replaces @testing-library/user-event's keyboard(), which shipped in the
 * webview bundle only for this.
 */
export interface Hotkey {
  key: string;
  shift?: boolean;
}

const CODES: Record<string, string> = {
  "=": "Equal",
  "+": "Equal",
  "-": "Minus",
  _: "Minus",
};

function codeFor(key: string): string {
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  return CODES[key] ?? "";
}

export function dispatchTableHotkey(target: EventTarget, hotkey: Hotkey, isMac: boolean): void {
  const primary = isMac
    ? { key: "Meta", code: "MetaLeft" }
    : { key: "Control", code: "ControlLeft" };
  const state = { metaKey: false, ctrlKey: false, shiftKey: false };
  const fire = (type: "keydown" | "keyup", key: string, code: string) =>
    target.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true, ...state }));

  if (isMac) state.metaKey = true; else state.ctrlKey = true;
  fire("keydown", primary.key, primary.code);
  if (hotkey.shift) {
    state.shiftKey = true;
    fire("keydown", "Shift", "ShiftLeft");
  }

  fire("keydown", hotkey.key, codeFor(hotkey.key));
  fire("keyup", hotkey.key, codeFor(hotkey.key));

  if (hotkey.shift) {
    state.shiftKey = false;
    fire("keyup", "Shift", "ShiftLeft");
  }
  if (isMac) state.metaKey = false; else state.ctrlKey = false;
  fire("keyup", primary.key, primary.code);
}

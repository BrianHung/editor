import type { Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, describe, expect, test } from "vitest";
import { createState, defineCommand, defineKeymap, defineNodes, type Extension, keysOf, Priority, resolveExtension, union, withPriority } from "../src";

const base = defineNodes({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

let view: EditorView | undefined;
afterEach(() => view?.destroy());

/** What each key press ran: the name of the first binding that took it, or null when none did. */
function keys(extension: Extension) {
  view = new EditorView(document.createElement("div"), { state: createState(union(base, extension)) });
  const mounted = view;
  return (combo: string) => {
    const parts = combo.split("-");
    const key = parts.pop() ?? combo;
    const event = new KeyboardEvent("keydown", { key, ctrlKey: parts.includes("Mod"), shiftKey: parts.includes("Shift"), cancelable: true });
    ran = null;
    mounted.someProp("handleKeyDown", (f) => f(mounted, event));
    return ran;
  };
}

let ran: string | null = null;
const named =
  (name: string, applies = true): Command =>
  () => {
    if (applies) ran = name;
    return applies;
  };

describe("keymaps", () => {
  test("a key a higher keymap binds to null reaches no lower keymap, in any modifier order", () => {
    const press = keys(
      union(
        defineKeymap({ Tab: named("indent"), "Mod-Shift-x": named("strike"), Enter: named("split") }),
        withPriority(defineKeymap({ Tab: null, "Shift-Mod-x": null }), Priority.high),
      ),
    );
    expect(press("Tab")).toBeNull();
    expect(press("Mod-Shift-x")).toBeNull();
    expect(press("Enter")).toBe("split");
  });

  test("a keymap made again under a new null loses its only key", () => {
    const lower = defineKeymap({ Enter: named("split") });
    const state = createState(union(base, lower));
    const { plugins } = resolveExtension(union(base, lower, withPriority(defineKeymap({ Enter: null }), Priority.high)), { schema: state.schema, state });
    view = new EditorView(document.createElement("div"), { state: state.reconfigure({ plugins }) });
    const mounted = view;
    ran = null;
    mounted.someProp("handleKeyDown", (f) => f(mounted, new KeyboardEvent("keydown", { key: "Enter" })));
    expect(ran).toBeNull();
  });

  test("null unbinds only below it: a keymap above still has the key", () => {
    const press = keys(
      union(
        withPriority(defineKeymap({ Tab: named("menu") }), Priority.highest),
        withPriority(defineKeymap({ Tab: null }), Priority.high),
        defineKeymap({ Tab: named("indent") }),
      ),
    );
    expect(press("Tab")).toBe("menu");
  });

  test("a named command moves to other keys with bind, and bind([]) unbinds it", () => {
    const send = defineCommand({ name: "send", keys: ["Enter"], fallback: named("send") });
    const newLine = defineCommand({ name: "newLine", keys: ["Enter"], fallback: named("newLine") });
    // Enter sends; bound at a higher priority than the new line, it wins.
    expect(keys(union(withPriority(send.keymap, Priority.default), newLine.keymap))("Enter")).toBe("send");
    view?.destroy();
    // Rebound to ⌘Enter, Enter is the new line's again.
    const linear = keys(union(send.keys(["Mod-Enter"]), newLine.keys(["Enter", "Shift-Enter"])));
    expect(linear("Mod-Enter")).toBe("send");
    expect(linear("Enter")).toBe("newLine");
    expect(linear("Shift-Enter")).toBe("newLine");
    view?.destroy();
    // The highest bind wins, and [] unbinds.
    const off = keys(union(send.keys(["Mod-Enter"]), withPriority(send.keys([]), Priority.high)));
    expect(off("Mod-Enter")).toBeNull();
    expect(off("Enter")).toBeNull();
  });

  test("keysOf names the keys bound to a command: its defaults, a bind's, none when unbound or absent", () => {
    const find = defineCommand({ name: "find", keys: ["Mod-f", "F3"], fallback: named("find") });
    const state = (extension: Extension) => createState(union(base, extension));
    expect(keysOf(state(union()), find)).toEqual([]);
    expect(keysOf(state(find.keymap), find)).toEqual(["Mod-f", "F3"]);
    // A handler binds the defaults too.
    expect(keysOf(state(find.handler(named("other"))), find)).toEqual(["Mod-f", "F3"]);
    expect(keysOf(state(union(find.keymap, find.keys(["Mod-Shift-f"]))), find)).toEqual(["Mod-Shift-f"]);
    expect(keysOf(state(union(find.keymap, find.keys([]))), find)).toEqual([]);
  });

  test("a command's key priority: one bound high beats a default keymap, one bound low doesn't", () => {
    const high = defineCommand({ name: "send", keys: ["Enter"], priority: Priority.high, fallback: named("send") });
    expect(keys(union(defineKeymap({ Enter: named("split") }), high.keymap))("Enter")).toBe("send");
    view?.destroy();
    const low = defineCommand({ name: "send", keys: ["Enter"], fallback: named("send") });
    expect(keys(union(defineKeymap({ Enter: named("split") }), low.keymap))("Enter")).toBe("split");
  });

  test("a key handler runs for the command's keys only: pressed, before its handlers; run another way, never", () => {
    const send = defineCommand({ name: "send", keys: ["Enter"], fallback: named("send") });
    const press = keys(union(send.keyHandler(named("continueList")), send.handler(named("guard", false))));
    expect(press("Enter")).toBe("continueList");
    // Run as a button runs it, the key handler isn't asked: the command's handlers and fallback are.
    ran = null;
    const mounted = view;
    expect(mounted && send(mounted.state, mounted.dispatch, mounted)).toBe(true);
    expect(ran).toBe("send");
    view?.destroy();
    // A key handler that doesn't apply passes the key on to the command.
    expect(keys(send.keyHandler(named("continueList", false)))("Enter")).toBe("send");
  });
});

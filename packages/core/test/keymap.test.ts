import { EditorView } from "prosemirror-view";
import { afterEach, describe, expect, test } from "vitest";
import { Command, createState, type Extension, keymap, nodeSpecs, Prec, union, ariaKeyShortcuts } from "../src";
import { resolveExtension } from "../src/binding";

const base = nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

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
  test("a key bound to null stops lower keymaps", () => {
    // a key a higher keymap binds to null reaches no lower keymap, in any modifier order
    const press = keys(
      union(
        keymap.of({ Tab: named("indent"), "Mod-Shift-x": named("strike"), Enter: named("split") }),
        Prec.high(keymap.of({ Tab: null, "Shift-Mod-x": null })),
      ),
    );
    expect(press("Tab")).toBeNull();
    expect(press("Mod-Shift-x")).toBeNull();
    expect(press("Enter")).toBe("split");
  });

  test("a keymap made again under a new null loses its only key", () => {
    const lower = keymap.of({ Enter: named("split") });
    const state = createState(union(base, lower));
    const { plugins } = resolveExtension(union(base, lower, Prec.high(keymap.of({ Enter: null }))), { schema: state.schema, state });
    view = new EditorView(document.createElement("div"), { state: state.reconfigure({ plugins }) });
    const mounted = view;
    ran = null;
    mounted.someProp("handleKeyDown", (f) => f(mounted, new KeyboardEvent("keydown", { key: "Enter" })));
    expect(ran).toBeNull();
  });

  test("null unbinds only below it: a keymap above still has the key", () => {
    const press = keys(union(Prec.highest(keymap.of({ Tab: named("menu") })), Prec.high(keymap.of({ Tab: null })), keymap.of({ Tab: named("indent") })));
    expect(press("Tab")).toBe("menu");
  });

  test("bind moves a named command; bind([]) unbinds it", () => {
    const send = Command.define({ name: "send", keys: ["Enter"], fallback: named("send") });
    const newLine = Command.define({ name: "newLine", keys: ["Enter"], fallback: named("newLine") });
    // Enter sends; bound at a higher priority than the new line, it wins.
    expect(keys(union(Prec.default(send.keyBinding), newLine.keyBinding))("Enter")).toBe("send");
    view?.destroy();
    // Rebound to ⌘Enter, Enter is the new line's again.
    const linear = keys(union(send.keys(["Mod-Enter"]), newLine.keys(["Enter", "Shift-Enter"])));
    expect(linear("Mod-Enter")).toBe("send");
    expect(linear("Enter")).toBe("newLine");
    expect(linear("Shift-Enter")).toBe("newLine");
    view?.destroy();
    // The highest bind wins, and [] unbinds.
    const off = keys(union(send.keys(["Mod-Enter"]), Prec.high(send.keys([]))));
    expect(off("Mod-Enter")).toBeNull();
    expect(off("Enter")).toBeNull();
  });

  test("keysOf names a command's bound keys", () => {
    // keysOf names the keys bound to a command: its defaults, a bind's, none when unbound or absent
    const find = Command.define({ name: "find", keys: ["Mod-f", "F3"], fallback: named("find") });
    const state = (extension: Extension) => createState(union(base, extension));
    expect(Command.keysOf(state(union()), find)).toEqual([]);
    expect(Command.keysOf(state(find.keyBinding), find)).toEqual(["Mod-f", "F3"]);
    // A handler binds the defaults too.
    expect(Command.keysOf(state(find.handler.of(named("other"))), find)).toEqual(["Mod-f", "F3"]);
    expect(Command.keysOf(state(union(find.keyBinding, find.keys(["Mod-Shift-f"]))), find)).toEqual(["Mod-Shift-f"]);
    expect(Command.keysOf(state(union(find.keyBinding, find.keys([]))), find)).toEqual([]);
  });

  test("a high-bound key beats the default keymap", () => {
    // a command's key priority: one bound high beats a default keymap, one bound low doesn't
    const high = Command.define({ name: "send", keys: ["Enter"], prec: Prec.high, fallback: named("send") });
    expect(keys(union(keymap.of({ Enter: named("split") }), high.keyBinding))("Enter")).toBe("send");
    view?.destroy();
    const low = Command.define({ name: "send", keys: ["Enter"], fallback: named("send") });
    expect(keys(union(keymap.of({ Enter: named("split") }), low.keyBinding))("Enter")).toBe("split");
  });

  test("a key handler runs only for the command's keys", () => {
    // a key handler runs for the command's keys only: pressed, before its handlers; run another way, never
    const send = Command.define({ name: "send", keys: ["Enter"], fallback: named("send") });
    const press = keys(union(send.keyHandler.of(named("continueList")), send.handler.of(named("guard", false))));
    expect(press("Enter")).toBe("continueList");
    // Run as a button runs it, the key handler isn't asked: the command's handlers and fallback are.
    ran = null;
    const mounted = view;
    expect(mounted && send(mounted.state, mounted.dispatch, mounted)).toBe(true);
    expect(ran).toBe("send");
    view?.destroy();
    // A key handler that doesn't apply passes the key on to the command.
    expect(keys(send.keyHandler.of(named("continueList", false)))("Enter")).toBe("send");
  });
});

describe("keys of a command another holds", () => {
  const base = nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

  // A higher keymap's `null` takes the key from every lower keymap (keymap), so the command no
  // longer runs on it, and `keysOf` doesn't name it: no `aria-keyshortcuts` filled from it (toolbar, a
  // fold's arrow, a to-do's line) announces a key that does nothing.
  test("keysOf leaves out a key a higher keymap unbound with null", () => {
    let ran = 0;
    const toggle = Command.define({ name: "toggle", keys: ["Mod-Enter"], fallback: () => (ran++, true) });
    const state = createState(union(base, toggle.keyBinding, Prec.highest(keymap.of({ "Mod-Enter": null }))));
    const view = new EditorView(document.createElement("div"), { state });
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, metaKey: true })));
    view.destroy();
    expect(ran).toBe(0);
    expect(ariaKeyShortcuts(Command.keysOf(state, toggle))).toBe("");
  });
});

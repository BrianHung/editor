import { type ChangeDetails, createState, plugin, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { basicSetup } from "@editor-components/basic";
import { Plugin, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { type CompletionSource, autocompletion, autocompletionOf } from "../src";

// A `/` menu written without React, from the plugin's state, its listeners and its commands only:
// what a binding for another framework would do.

const blocks: CompletionSource = (ctx) => {
  const t = ctx.trigger("/");
  return (
    t && {
      from: t.from,
      queryFrom: t.queryFrom,
      options: ["Heading", "Quote", "Divider"].map((label) => ({ label, apply: "" })),
      validFor: /^\w*$/,
    }
  );
};

/** The menu: a list drawn from the plugin's state each update, its rows highlighting on a pointer move and picking on a click. */
const menu = plugin.of(
  new Plugin({
    view(view) {
      const list = document.createElement("ul");
      list.setAttribute("role", "listbox");
      view.dom.after(list);
      const draw = () => {
        const open = autocompletionOf(view.state);
        list.hidden = !open;
        list.replaceChildren(
          ...(open?.options ?? []).map((option, index) => {
            const row = document.createElement("li");
            row.textContent = option.completion.label;
            row.setAttribute("aria-selected", String(index === open?.highlighted));
            row.onmousemove = (event) => autocompletion.highlight(index, { reason: "pointer", event })(view.state, view.dispatch, view);
            row.onclick = (event) => autocompletion.acceptAt(index, { reason: "pointer", event })(view.state, view.dispatch, view);
            return row;
          }),
        );
      };
      draw();
      return { update: draw, destroy: () => list.remove() };
    },
  }),
);

let view: EditorView | undefined;
afterEach(() => view?.destroy());

const heard: string[] = [];
let refuse: string | null = null;
const hear = (name: string) => (value: unknown, details: ChangeDetails) => {
  heard.push(`${name} ${value} ${details.reason}`);
  if (refuse === name) details.cancel();
};

function mount() {
  const listeners = { onOpenChange: hear("open"), onQueryChange: hear("query"), onHighlightChange: hear("highlight") };
  const state = createState(union(basicSetup(), autocompletion({ sources: [blocks], ...listeners }), menu), { content: "<p>a</p>" });
  const host = document.createElement("div");
  document.body.append(host);
  view = new EditorView(host, { state: state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2))), dispatchTransaction });
  return view;
}

const settle = () => new Promise((resolve) => setTimeout(resolve));
const rows = () => [...document.querySelectorAll("[role=listbox] li")];
const selected = () => rows().find((row) => row.getAttribute("aria-selected") === "true")?.textContent;
const press = (view: EditorView, key: string) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, cancelable: true })));
const type = async (view: EditorView, text: string) => {
  for (const ch of text) view.dispatch(view.state.tr.insertText(ch));
  await settle();
};

test("a plain DOM / menu hears typing, keys and the pointer", async () => {
  const view = mount();
  await type(view, " /");
  expect(rows().map((row) => row.textContent)).toEqual(["Heading", "Quote", "Divider"]);
  press(view, "ArrowDown");
  expect(selected()).toBe("Quote");
  rows()[2]!.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  expect(selected()).toBe("Divider");
  await type(view, "q");
  expect(selected()).toBe("Quote");
  press(view, "Escape");
  expect(rows()).toEqual([]);
  expect(heard).toEqual(["open true input", "highlight 1 keyboard", "highlight 2 pointer", "query q input", "highlight 0 input", "open false keyboard"]);
});

test("a listener's cancel keeps the menu as it was", async () => {
  heard.length = 0;
  const view = mount();
  await type(view, " /");
  refuse = "highlight";
  press(view, "ArrowDown");
  expect(selected()).toBe("Heading");
  refuse = "open";
  press(view, "Escape");
  expect(selected()).toBe("Heading");
  // Canceling an open closes the list for the word, as Escape does.
  refuse = null;
  press(view, "Escape");
  refuse = "open";
  await type(view, " /");
  expect(rows()).toEqual([]);
  refuse = null;
});

test("a canceled close still lets the caret move", async () => {
  // clicking out of an open / list whose onOpenChange cancels the close: the caret moves and the list stays as it was
  heard.length = 0;
  const view = mount();
  await type(view, " /");
  refuse = "open";
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
  refuse = null;
  expect(view.state.selection.from).toBe(1);
  expect(rows().map((row) => row.textContent)).toEqual(["Heading", "Quote", "Divider"]);
  expect(heard).toContain("open false imperative");
});

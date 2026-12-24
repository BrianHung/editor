import { createState, isActive, type MenuItem, menuItemState, plugin, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { basicSetup } from "@editor-components/basic";
import { blockItemsOf } from "@editor-components/extensions/block-types";
import { bold } from "@editor-components/extensions/bold";
import { italic } from "@editor-components/extensions/italic";
import { Plugin, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { bubbleMenu, bubbleMenuShows } from "../src";

// jsdom draws nothing: a command that scrolls the selection into view measures it.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

// A selection toolbar written without React, from the items, the bubble menu's state and the
// commands only: what a binding for another framework would do.

/** The toolbar: a button per offered item, drawn again from the state each update. */
const toolbar = (items: (view: EditorView) => readonly MenuItem[]) =>
  plugin.of(
    new Plugin({
      view(view) {
        const bar = document.createElement("div");
        bar.setAttribute("role", "toolbar");
        view.dom.after(bar);
        const draw = () => {
          bar.hidden = !bubbleMenuShows(view.state);
          bar.replaceChildren(
            ...items(view).flatMap((item) => {
              const { shown, enabled, active } = menuItemState(view.state, item);
              if (!shown) return [];
              const button = document.createElement("button");
              button.textContent = item.label;
              button.setAttribute("aria-pressed", String(active));
              if (!enabled) button.setAttribute("aria-disabled", "true");
              button.onmousedown = (event) => event.preventDefault();
              button.onclick = () => void (enabled && item.run(view.state, view.dispatch, view));
              return [button];
            }),
          );
        };
        draw();
        return { update: draw, destroy: () => bar.remove() };
      },
    }),
  );

let view: EditorView | undefined;
afterEach(() => {
  view?.destroy();
  document.body.replaceChildren();
});

test("a selection toolbar without React", async () => {
  // a toolbar in plain JavaScript reads the items, isActive and bubbleMenuShows, and runs the items' commands, as a binding for another framework would
  const place = document.body.appendChild(document.createElement("div"));
  const marks = [bold.item, italic.item];
  const headings = (v: EditorView) => blockItemsOf(v.state).filter((item) => item.name.startsWith("heading-"));
  const state = createState(
    union(
      basicSetup(),
      bubbleMenu(),
      toolbar((v) => [...marks, ...headings(v)]),
    ),
    { content: "<p>hello world</p>" },
  );
  view = new EditorView(place, { state, dispatchTransaction });
  const bar = () => place.parentElement?.querySelector("[role=toolbar]") as HTMLElement;
  const button = (label: string) => [...bar().querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;

  view.focus();
  await new Promise((resolve) => setTimeout(resolve));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  expect(bar().hidden).toBe(false);
  expect(button("Heading 1")).toBeTruthy();

  button("Bold").click();
  expect(isActive(view.state, "strong")).toBe(true);
  expect(button("Bold").getAttribute("aria-pressed")).toBe("true");
  expect(button("Italic").getAttribute("aria-pressed")).toBe("false");

  button("Heading 1").click();
  expect(view.state.doc.firstChild?.type.name).toBe("heading");
  expect(button("Heading 1").getAttribute("aria-pressed")).toBe("true");

  bubbleMenu.close(view.state, view.dispatch);
  expect(bar().hidden).toBe(true);
});

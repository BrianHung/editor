import { basicSetup } from "@editor-components/basic";
import { type Command, plugin, type Popup, StateEffect } from "@editor-components/core";
import { act, cleanup, render } from "@testing-library/react";
import { Plugin, PluginKey } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createPortal } from "react-dom";
import { afterEach, expect, test } from "vitest";
import { Editor, type UsePopup, useEditorView, usePopup } from "../src";

afterEach(cleanup);

/** A popup a plugin opens at the paragraph at a position, as a feature's does. */
const setOpen = StateEffect.define<number | null>({ name: "setOpen" });
const key = new PluginKey<number | null>("note-popup");
const notes = plugin.of(
  new Plugin<number | null>({
    key,
    state: {
      init: () => null,
      apply: (tr, open) => {
        const set = StateEffect.valuesOf(tr, setOpen).at(-1);
        return set === undefined ? open : set;
      },
    },
  }),
);
const close: Command = (state, dispatch) => {
  if (key.getState(state) == null) return false;
  dispatch?.(StateEffect.add(state.tr, setOpen.of(null)));
  return true;
};
const note: Popup<{ pos: number }> = {
  open: (state) => {
    const pos = key.getState(state);
    return pos == null ? null : { pos };
  },
  close,
};

let view: EditorView;
let popup: UsePopup<{ pos: number }>;
function Note() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  popup = usePopup(note);
  if (!popup.open) return null;
  return (
    <div {...popup.popupProps}>
      <input aria-label="Note" />
      {createPortal(<button {...popup.partProps}>List</button>, document.body)}
    </div>
  );
}

const tick = () => act(async () => void (await new Promise((done) => setTimeout(done))));

test("usePopup opens from plugin state and closes on focus out", async () => {
  // open from the plugin's state, anchored at its node; focus into a part's portal keeps it, Tab out closes it
  const outside = document.createElement("button");
  document.body.append(outside);
  render(
    <Editor.Root extensions={[basicSetup(), notes]} defaultContent="<p>one</p><p>two</p>">
      <Editor.Content />
      <Note />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(popup.open).toBe(false);
  await act(async () => void view.dispatch(StateEffect.add(view.state.tr, setOpen.of(5))));
  expect(popup.target).toEqual({ pos: 5 });
  expect(popup.anchor?.contextElement).toBe(view.nodeDOM(5));

  const field = document.querySelector<HTMLInputElement>("[aria-label=Note]")!;
  const part = document.querySelector<HTMLButtonElement>("[data-popup-part]")!;
  field.focus();
  part.focus();
  await tick();
  expect(popup.open).toBe(true);

  outside.focus();
  await tick();
  expect(popup.open).toBe(false);
  outside.remove();
});

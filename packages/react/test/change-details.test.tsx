// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { changeListener, type ChangeReason, isChangeCanceled, plugin, StateEffect, union } from "@editor-components/core";
import { docOf } from "@editor-components/test-utils";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "../src";
import { effectValues } from "../../core/src/transaction";

afterEach(cleanup);
// jsdom lays nothing out; scrolling the selection into view measures a range.
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => document.createElement("div").getBoundingClientRect();

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** What the browser hands over with a clipboard or drag event: `html`, and a place to write to. */
function transfer(html: string) {
  const data = new Map<string, string>([["text/html", html]]);
  return {
    types: [...data.keys()],
    files: [],
    items: [],
    getData: (type: string) => data.get(type) ?? "",
    setData: (type: string, value: string) => void data.set(type, value),
    clearData: () => data.clear(),
  };
}

function fire(type: string, init: Record<string, unknown>, target: Element = view.dom) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  for (const [name, value] of Object.entries(init)) Object.defineProperty(event, name, { value });
  target.dispatchEvent(event);
}

test("each change says why, from the event that made it", async () => {
  // typing, a paste, a drop, a cut, a click and a key's command, through Editor.Root, each with the DOM event behind it
  const heard: { reason: ChangeReason; event: string | undefined }[] = [];
  const extension = basicSetup();
  render(
    <Editor.Root
      extension={extension}
      defaultContent={docOf(extension, ({ doc, p }) => doc(p("hello world")))}
      onStateChange={(_, details) => void heard.push({ reason: details.reason, event: details.event?.type })}
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  // jsdom lays nothing out: a point is a place in the text.
  view.posAtCoords = () => ({ pos: 3, inside: -1, affinity: 1 });
  const told = async (act_: () => void) => {
    heard.length = 0;
    await act(async () => act_());
    return heard[0];
  };
  view.focus();
  expect(await told(() => fire("beforeinput", { inputType: "insertText", data: "x", getTargetRanges: () => [] }))).toEqual({
    reason: "input",
    event: "beforeinput",
  });
  expect(await told(() => fire("paste", { clipboardData: transfer("<p>pasted</p>") }))).toEqual({ reason: "paste", event: "paste" });
  expect(await told(() => fire("drop", { dataTransfer: transfer("<p>dropped</p>"), clientX: 1, clientY: 1 }))).toEqual({ reason: "drop", event: "drop" });
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 4))));
  expect(await told(() => fire("cut", { clipboardData: transfer("") }))).toEqual({ reason: "cut", event: "cut" });
  expect(await told(() => fireEvent.keyDown(view.dom, { key: "Enter" }))).toEqual({ reason: "keyboard", event: "keydown" });
  // A click puts the caret where it lands; mousedown is the event behind it.
  const clicked = await told(() => {
    fireEvent.mouseDown(view.dom, { button: 0, clientX: 1, clientY: 1, detail: 1 });
    fireEvent.mouseUp(view.dom, { button: 0, clientX: 1, clientY: 1, detail: 1 });
  });
  expect(clicked?.reason).toBe("pointer");
  // Code with no event in flight: once the click's task is over.
  await act(() => new Promise<void>((done) => setTimeout(done)));
  expect(await told(() => view.dispatch(view.state.tr.insertText("!")))).toEqual({ reason: "imperative", event: undefined });
});

// A feature's value, kept in its plugin's state: a count its effect sets.
const count = StateEffect.define<number>({ name: "count" });
const key = new PluginKey<number>("count");
const counted = plugin.of(
  new Plugin({
    key,
    state: {
      init: () => 0,
      apply: (tr, value, before, after) => {
        const next = effectValues(tr, count).at(-1) ?? value;
        return isChangeCanceled(tr, key, { value, next, before, after }) ? value : next;
      },
    },
  }),
);

test("onStateChange never hears a canceled change", async () => {
  // the Root's listener hears after the features' listeners, and only what they let through
  const heard: number[] = [];
  const extension = union(
    basicSetup(),
    counted,
    changeListener(
      key,
      (value) => value,
      (value, details) => {
        if (value === 2) details.cancel();
      },
    ),
  );
  render(
    <Editor.Root extension={extension} onStateChange={(state) => void heard.push(key.getState(state) ?? -1)}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  for (const value of [1, 2, 3]) await act(async () => void view.dispatch(StateEffect.add(view.state.tr, count.of(value))));
  // The canceled one is kept without its change: the count it heard stays 1.
  expect(heard).toEqual([1, 1, 3]);
  expect(key.getState(view.state)).toBe(3);
});

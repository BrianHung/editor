import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ReactElement } from "react";
import { afterEach, expect, test } from "vitest";
import { type CompletionSource, autocompletion } from "../src";
import { Autocomplete, useAutocomplete } from "../src/react";

afterEach(cleanup);
Element.prototype.scrollIntoView = () => {};

const section = { name: "People" };
const people: CompletionSource = (ctx) => {
  const t = ctx.trigger("@");
  const options = ["Ada Lovelace", "Alan Turing", "Alonzo Church", "Grace Hopper"].map((label) => ({ label, section }));
  return t && { from: t.from, queryFrom: t.queryFrom, options, validFor: /^\w*$/ };
};

const renders: Record<string, number> = {};
const counters = new Map<string, (props: Record<string, unknown>) => ReactElement>();
/** A `render` that counts the part's renders under `id`: one function per id, so it is the same prop each time. */
const counted = (id: string) => {
  let counter = counters.get(id);
  if (!counter) {
    counter = (props) => {
      renders[id] = (renders[id] ?? 0) + 1;
      return <div {...props} />;
    };
    counters.set(id, counter);
  }
  return counter;
};

let view: EditorView;
function Menu() {
  view = useEditorView() ?? view;
  const list = useAutocomplete();
  return (
    <Autocomplete.Root value={list}>
      <Autocomplete.Status empty="No results" render={counted("status")} />
      <Autocomplete.List aria-label="People">
        <Autocomplete.Group>
          <Autocomplete.GroupLabel render={counted("label")}>People</Autocomplete.GroupLabel>
          {list.options.map((option, index) => (
            <Autocomplete.Item key={option.completion.label} index={index} render={counted(option.completion.label)}>
              {option.completion.label}
            </Autocomplete.Item>
          ))}
        </Autocomplete.Group>
      </Autocomplete.List>
    </Autocomplete.Root>
  );
}

test("typing and moving the highlight render only the parts whose slice changed", async () => {
  render(
    <Editor.Root extension={union(basicSetup(), autocompletion({ sources: [people] }))} defaultContent="<p>hi</p>">
      <Menu />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3))));
  for (const ch of " @") await act(async () => view.dispatch(view.state.tr.insertText(ch)));
  for (const id of Object.keys(renders)) delete renders[id];

  // Typing narrows the list; the status and the group's label show the same as before.
  for (const ch of "al") await act(async () => view.dispatch(view.state.tr.insertText(ch)));
  expect({ status: renders.status ?? 0, label: renders.label ?? 0 }).toEqual({ status: 0, label: 0 });

  // A key moves the highlight from one option to the next: the other options don't draw again.
  for (const id of Object.keys(renders)) delete renders[id];
  await act(async () => void autocompletion.next(view.state, view.dispatch, view));
  expect(renders).toEqual({ "Ada Lovelace": 1, "Alan Turing": 1 });
});

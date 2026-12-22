import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { type CompletionSource, autocompletion } from "../src";
import { Autocomplete, useAutocomplete } from "../src/react";

afterEach(cleanup);
Element.prototype.scrollIntoView = () => {};

const people: CompletionSource = (ctx) => {
  const t = ctx.trigger("@");
  return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Ada" }], validFor: /^\w*$/ };
};

let view: EditorView;
function Menu() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  const list = useAutocomplete();
  if (!list.open) return null;
  return (
    <Autocomplete.Root value={list}>
      <Autocomplete.List aria-label="People">
        {/* An app's own click that takes the pick over (opens a dialog first), as every composer part allows. */}
        <Autocomplete.Item index={0} onClick={(e) => e.preventDefault()}>
          Ada
        </Autocomplete.Item>
      </Autocomplete.List>
    </Autocomplete.Root>
  );
}

// The app's `onClick` runs before the Item picks, so its `preventDefault` stops the pick, as it
// stops Composer.Send, Expand, Stop, Cancel and the attachment buttons.
test("an Item whose onClick prevents the default doesn't pick", async () => {
  render(
    <Editor.Root extension={union(basicSetup(), autocompletion({ sources: [people] }))} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p()))}>
      <Menu />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1))));
  for (const ch of "@a") await act(async () => view.dispatch(view.state.tr.insertText(ch)));
  const option = document.querySelector("[role=option]")!;
  await act(async () => fireEvent.click(option));
  expect(view.state.doc.textContent).toBe("@a");
});

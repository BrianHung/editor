import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { type CompletionSource, autocompletion } from "../src";
import { type CompletionPreview, useAutocomplete, useCompletionPreview } from "../src/react";

afterEach(cleanup);

const people: CompletionSource = (ctx) => {
  const t = ctx.trigger("@");
  return (
    t && {
      from: t.from,
      queryFrom: t.queryFrom,
      options: [
        { label: "Ada", preview: "first" },
        { label: "Alan", preview: "second" },
      ],
    }
  );
};

/** A popup at y 100 with a list of two rows 30px tall from its top. */
function popupWith() {
  const popup = document.createElement("div");
  const list = document.createElement("div");
  list.dataset.slot = "autocomplete-list";
  popup.append(list);
  popup.getBoundingClientRect = () => new DOMRect(0, 100, 200, 90);
  for (let i = 0; i < 2; i++) {
    const row = document.createElement("div");
    row.dataset.slot = "autocomplete-item";
    row.getBoundingClientRect = () => new DOMRect(0, 100 + i * 30, 200, 30);
    list.append(row);
  }
  document.body.append(popup);
  return popup;
}

let view: EditorView;
let shown: CompletionPreview<string>;
let popup: HTMLElement;
function Preview() {
  view = useEditorView() ?? view;
  const list = useAutocomplete<{ label: string; preview: string }>();
  // Marked as the parts mark it.
  for (const [i, row] of popup.querySelectorAll<HTMLElement>("[data-slot=autocomplete-item]").entries())
    row.toggleAttribute("data-highlighted", i === list.highlighted);
  shown = useCompletionPreview(popup, { open: list.open, highlighted: list.highlighted, preview: list.highlightedOption?.completion.preview });
  return null;
}

test("the preview waits for a person to move the highlight, then centers on it", async () => {
  popup = popupWith();
  render(
    <Editor.Root extension={union(basicSetup(), autocompletion({ sources: [people] }))} defaultContent="<p>hi</p>">
      <Preview />
      <Editor.Content />
    </Editor.Root>,
  );
  const open = async () => {
    await act(async () => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3))));
    await act(async () => view.dispatch(view.state.tr.insertText(" @")));
  };
  await open();
  // A list just opened shows only its rows, and code moving its highlight is no person's move.
  expect(shown.preview).toBeUndefined();
  await act(async () => autocompletion.highlight(1)(view.state, view.dispatch));
  expect(shown.preview).toBeUndefined();

  await act(async () => autocompletion.highlight(1, { reason: "pointer" })(view.state, view.dispatch));
  expect(shown).toEqual({ preview: "second", top: 45 });

  // A list opened again waits again.
  await act(async () => autocompletion.close(view.state, view.dispatch));
  await open();
  expect(shown.preview).toBeUndefined();
  popup.remove();
});

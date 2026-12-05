import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { type CompletionSource, defineAutocomplete } from "../src";
import { Autocomplete, useAutocomplete } from "../src/react";

afterEach(cleanup);
// jsdom has no layout.
Element.prototype.scrollIntoView = () => {};

const section = { name: "People" };
const people: CompletionSource = (ctx) => {
  const t = ctx.trigger("@");
  return (
    t && {
      from: t.from,
      queryFrom: t.queryFrom,
      options: [
        { label: "Ada Lovelace", section },
        { label: "Alan Turing", section },
      ],
      validFor: /^\w*$/,
    }
  );
};

let view: EditorView;
function Menu() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  const list = useAutocomplete();
  if (!list.open) return null;
  return (
    <Autocomplete.Provider value={list}>
      <Autocomplete.List aria-label="People">
        {list.groups.map((group) => (
          <Autocomplete.Group key={group.section?.name} label={group.section?.name}>
            {group.options.map(({ option, index }) => (
              <Autocomplete.Item key={option.completion.label} index={index}>
                <Autocomplete.Label option={option} />
              </Autocomplete.Item>
            ))}
          </Autocomplete.Group>
        ))}
      </Autocomplete.List>
    </Autocomplete.Provider>
  );
}

test("the list is a listbox the text controls, with grouped options, the highlight as aria-activedescendant, and the match marked", async () => {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineAutocomplete({ sources: [people] }))} defaultContent="<p>hi </p>">
      <Menu />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4))));
  // Typed one character at a time, as a person does.
  for (const ch of "@al") await act(async () => view.dispatch(view.state.tr.insertText(ch)));

  const list = document.querySelector("[role=listbox]")!;
  expect(view.dom.getAttribute("aria-controls")).toBe(list.id);
  const group = list.querySelector("[role=group]")!;
  expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("People");
  const options = [...list.querySelectorAll("[role=option]")];
  // A prefix first, then initials.
  expect(options.map((o) => o.textContent)).toEqual(["Alan Turing", "Ada Lovelace"]);
  expect(view.dom.getAttribute("aria-activedescendant")).toBe(options[0]!.id);
  expect(options[0]!.getAttribute("aria-selected")).toBe("true");
  expect(options[0]!.querySelector("mark")?.textContent).toBe("Al");
  expect(view.dom.querySelector("[data-autocomplete-query]")?.textContent).toBe("@al");
});

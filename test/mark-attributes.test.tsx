import { basicSetup } from "@editor-components/basic";
import { createState, type Extension, markAttributes } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { Editor, ownedView, viewComponentsOf } from "@editor-components/react";
import { useEditorDispatch } from "@editor-components/react/utils";
import { suggestions } from "@editor-components/review";
import { ProseMirror, ProseMirrorDoc } from "@handlewithcare/react-prosemirror";
import { act, cleanup, render } from "@testing-library/react";
import type { Node, Schema } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { type ReactElement, useState } from "react";
import { afterEach, expect, test } from "vitest";

afterEach(cleanup);

const features = [basicSetup(), suggestions()];
const schema = createState(features).schema;
const names = Object.keys(schema.marks);
/** Every mark the features define, each given a class of its own. */
const looks: Extension = markAttributes.of(Object.fromEntries(names.map((name) => [name, { class: `look-${name}` }])));
const extension = [features, looks];

/** A paragraph with one word for each mark, required attributes filled in. */
function everyMark(schema: Schema): Node {
  const words = names.map((name) => {
    const type = schema.marks[name];
    if (!type) throw new Error(name);
    const attrs = Object.fromEntries(
      Object.entries(type.spec.attrs ?? {})
        .filter(([, spec]) => !("default" in spec))
        .map(([attr]) => [attr, "x"]),
    );
    return schema.text(name, [type.create(attrs)]);
  });
  return schema.node("doc", null, [schema.node("paragraph", null, words)]);
}

function Owned({ initial }: { initial: EditorState }) {
  const [state, setState] = useState(initial);
  return (
    <ProseMirror state={state} dispatchTransaction={useEditorDispatch(setState)} {...viewComponentsOf(state)}>
      <ProseMirrorDoc />
    </ProseMirror>
  );
}

const content = everyMark(schema).toJSON();
const bindings: [string, () => ReactElement][] = [
  [
    "Editor.Root",
    () => (
      <Editor.Root extensions={extension} defaultContent={content}>
        <Editor.Content />
      </Editor.Root>
    ),
  ],
  [
    "Editor.Static",
    () => (
      <Editor.Static extensions={extension} content={content}>
        <Editor.Content />
      </Editor.Static>
    ),
  ],
  ["an owned view", () => <Owned initial={createState([extension, ownedView()], { content })} />],
];

test.each(bindings)("every mark gets its markAttributes under %s", async (_, element) => {
  // each mark's element, wherever React draws it, carries the class its look gives it
  const { container } = render(element());
  await act(async () => {});
  for (const name of names) expect(container.querySelector(`.look-${name}`)?.textContent, name).toBe(name);
});

test("every mark gets its markAttributes in a plain view", () => {
  // the view's own mark views, with no framework drawing marks
  const state = createState(extension, { content });
  const view = new EditorView(document.createElement("div"), { state, dispatchTransaction });
  for (const name of names) expect(view.dom.querySelector(`.look-${name}`)?.textContent, name).toBe(name);
  view.destroy();
});

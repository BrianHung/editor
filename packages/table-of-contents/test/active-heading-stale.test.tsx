import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { blockIds } from "@editor-components/block-ids";
import { union } from "@editor-components/core";
import { Editor, useEditorState, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { tableOfContents } from "../src";
import { useActiveHeading } from "../src/react";

afterEach(cleanup);

const observed = new Set<Element>();
class Observer {
  observe(el: Element) {
    observed.add(el);
  }
  unobserve(el: Element) {
    observed.delete(el);
  }
  disconnect() {
    observed.clear();
  }
}
Object.assign(window, { IntersectionObserver: Observer });

let view: EditorView;
function Probe() {
  view = useEditorView() ?? view;
  useActiveHeading({ headings: useEditorState(tableOfContents.headingsOf) });
  return null;
}

// Wrapping a heading in a quote redraws its element, but the headings array is kept: no heading changed.
test("the active heading watches a redrawn heading's element", async () => {
  render(
    <Editor.Root
      extension={union(basicSetup(), blockIds(), tableOfContents())}
      defaultContent={docOf(basicSetup(), ({ doc, h2, p }) => doc(p("a"), h2("Goals"), p("b")))}
    >
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void view.dispatch(view.state.tr.insertText("!", 1)));
  const before = view.dom.querySelector("h2");
  expect(observed.size === 1 && observed.has(before!)).toBe(true);
  const range = view.state.doc.resolve(5).blockRange()!;
  await act(async () => void view.dispatch(view.state.tr.wrap(range, [{ type: view.state.schema.nodes.blockquote! }])));
  const heading = view.dom.querySelector("h2");
  expect(heading).not.toBe(before);
  expect(observed.size === 1 && observed.has(heading!)).toBe(true);
});

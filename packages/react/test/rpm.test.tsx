// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createState, nodeSpecs } from "@editor-components/core";
import { ProseMirror, ProseMirrorDoc, reactKeys } from "@handlewithcare/react-prosemirror";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useEditorState, useEditorView } from "../src";

// src/rpm.ts asks whether a part is inside a `<ProseMirror>` the one way react-prosemirror 4 lets
// it: its selector hook throws outside one. These hold that to the release installed.

afterEach(cleanup);

const nodes = nodeSpecs.of({
  doc: { content: "paragraph+" },
  paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

test("the probe is read from the react-prosemirror it was checked against", () => {
  const main = createRequire(import.meta.url).resolve("@handlewithcare/react-prosemirror");
  const { version } = JSON.parse(readFileSync(`${main.slice(0, main.lastIndexOf("/dist/"))}/package.json`, "utf8"));
  // A new release: check that its selector hook still throws outside a <ProseMirror>, or use what it exports for it.
  expect(version).toBe("4.0.2");
});

const seen: { view: boolean; text: string }[] = [];
function Part() {
  const view = useEditorView();
  const text = useEditorState((state) => state.doc.textContent);
  seen.push({ view: !!view, text });
  return null;
}
function Outside() {
  seen.push({ view: !!useEditorView(), text: "" });
  return null;
}
function Needs() {
  useEditorState();
  return null;
}

test("a part knows whether it is inside a <ProseMirror>", async () => {
  const state = createState(nodes, { content: "<p>one</p>" });
  render(
    <>
      <Outside />
      <ProseMirror defaultState={state.reconfigure({ plugins: [...state.plugins, reactKeys()] })}>
        <ProseMirrorDoc />
        <Part />
      </ProseMirror>
    </>,
  );
  await act(async () => {});
  expect(seen[0]).toEqual({ view: false, text: "" });
  expect(seen.at(-1)).toEqual({ view: true, text: "one" });
  // Outside an editor, a part that needs one says so.
  expect(() => render(<Needs />)).toThrow(/useEditorState/);
});

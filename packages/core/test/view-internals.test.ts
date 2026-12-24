import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { createState, nodeSpecs } from "../src";
import { type Selection, TextSelection } from "prosemirror-state";
import { flushDOM, holdDOMSelection, redescribeDoc } from "../src/view-internals";

// core/src/view-internals.ts reaches into prosemirror-view's private parts. Each reach is checked
// before it is used, so a release that moves one makes its feature step aside; this holds them to
// the release installed, so the step aside is a choice made here and not found in a bug report.

const nodes = nodeSpecs.of({
  doc: { content: "paragraph+" },
  paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

let view: EditorView | null = null;
afterEach(() => {
  view?.destroy();
  view = null;
});

test("private parts match the prosemirror-view checked", () => {
  const main = createRequire(import.meta.url).resolve("prosemirror-view");
  const { version } = JSON.parse(readFileSync(`${main.slice(0, main.lastIndexOf("/dist/"))}/package.json`, "utf8"));
  // Check each reach below against a new release before taking it.
  expect(version).toBe("1.45.0");
});

test("each private part the editor reaches for is where it looks", () => {
  view = new EditorView(document.body.appendChild(document.createElement("div")), { state: createState(nodes, { content: "<p>one</p>" }) });
  const observer = Reflect.get(view, "domObserver");
  expect(Array.isArray(observer.queue)).toBe(true);
  expect(typeof observer.forceFlush).toBe("function");
  expect(typeof Reflect.get(view, "domSel").sync).toBe("function");
  expect(Reflect.get(view.dom, "pmViewDesc")).toBe(Reflect.get(view, "docView"));
  // The proposed public reader isn't in this release: mutations are read through the observer (view.test.ts).
  expect(Reflect.get(view, "readDOMChange")).toBeUndefined();
});

test("a flush reads pending typing, as a key's does", () => {
  view = new EditorView(document.body.appendChild(document.createElement("div")), { state: createState(nodes, { content: "<p>one</p>" }) });
  const text = view.dom.querySelector("p")?.firstChild;
  if (!text) throw new Error("no text drawn");
  text.nodeValue = "one!";
  flushDOM(view);
  expect(view.state.doc.textContent).toBe("one!");
  redescribeDoc(view);
  expect(Reflect.get(view.dom, "pmViewDesc")).toBe(Reflect.get(view, "docView"));
});

test("during a press, only a new state selection is drawn", () => {
  view = new EditorView(document.body.appendChild(document.createElement("div")), { state: createState(nodes, { content: "<p>one</p><p>two</p>" }) });
  const reader = Reflect.get(view, "domSel");
  let drawn = 0;
  const sync = reader.sync.bind(reader);
  reader.sync = (force?: boolean) => {
    drawn++;
    sync(force);
  };
  const edit = () => view?.updateState(view.state.apply(view.state.tr.insertText("!", view.state.doc.content.size - 1)));
  let pressedAt: Selection | null = view.state.selection;
  holdDOMSelection(view, () => !!pressedAt && !!view?.state.selection.eq(pressedAt));
  edit();
  expect(drawn).toBe(0);
  view.updateState(view.state.apply(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2))));
  expect(drawn).toBe(1);
  pressedAt = null;
  edit();
  expect(drawn).toBe(2);
});

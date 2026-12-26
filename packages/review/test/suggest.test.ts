import { type Command, deleteBackward, type EditorMode, mode, undo } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { BlockSelection, blockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { collabPeers, setup } from "@editor-components/test-utils";
import { history } from "@editor-components/extensions/history";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { AllSelection, type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { findWrapping, liftTarget } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { type Change, suggestions, review } from "../src";

/** `state` in `mode`, as the `mode.set` command leaves it. */
function inMode(state: EditorState, to: EditorMode): EditorState {
  let next = state;
  mode.set(to)(state, (tr) => (next = state.apply(tr)));
  return next;
}

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  current = undefined;
});

let id = 0;
const suggesting = (content: Parameters<typeof setup>[1]) =>
  (current = setup([basicSetup(), suggestions({ generateId: () => `s${++id}` }), mode({ mode: "suggest" })], content));
const kinds = (state: Parameters<typeof review.changesOf>[0]) => review.changesOf(state).map((s) => s.kind);

/** Where the textblock whose text, but for the marks of a suggested break, starts with `text` starts. */
function start(view: EditorView, text: string): number {
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isTextblock && node.textContent.replace(/\u200B/g, "").startsWith(text)) found = pos + 1;
    return found < 0;
  });
  return found;
}

/** Paste `html`, or `text` when there is no HTML, as the browser hands it over. */
function paste(view: EditorView, html: string, text = "") {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const types = html ? ["text/html"] : ["text/plain"];
  const clipboardData = { getData: (type: string) => (type === "text/html" ? html : type === "text/plain" ? text : ""), types, files: [], items: [] };
  Object.defineProperty(event, "clipboardData", { value: clipboardData });
  view.dom.dispatchEvent(event);
}

test("typing inserts and Backspace deletes, marked", () => {
  // typing is an insertion and Backspace a deletion: the text stays, marked, until accepted or rejected
  const { view, type, press, select } = suggesting(({ doc, p }) => doc(p("Hello world")));
  select(6);
  type(" there");
  expect(view.state.doc.textContent).toBe("Hello there world");
  expect(kinds(view.state)).toEqual(["insert"]);
  // Backspace over the end of "world" keeps it, struck out.
  select(18);
  press("Backspace");
  // Backspace in text is the browser's own: ProseMirror reads the deleted character from the DOM.
  view.dispatch(view.state.tr.delete(17, 18));
  expect(view.state.doc.textContent).toBe("Hello there world");
  expect(kinds(view.state)).toEqual(["insert", "delete"]);
  expect(view.dom.querySelector("ins")?.textContent).toBe(" there");
  expect(view.dom.querySelector("del")?.textContent).toBe("d");
});

test("a suggestion's kind names what it does", () => {
  // a suggestion's kind says what it does: text typed over is a replacement, a mark or a Turn into a format
  const edits: [string, string, (editor: ReturnType<typeof setup>) => void, Change["kind"]][] = [
    ["typed over", "<p>one two</p>", ({ type, select }) => (select(1, 4), type("X")), "replace"],
    ["made bold", "<p>one two</p>", ({ press, select }) => (select(1, 4), press("Mod-b")), "format"],
    [
      "turned into a heading",
      "<p>one</p>",
      ({ view }) => view.dispatch(view.state.tr.setBlockType(1, 4, view.state.schema.nodes.heading!, { level: 1 })),
      "format",
    ],
    ["turned into a list", "<p>one</p>", ({ press, select }) => (select(2), press("Mod-Shift-8")), "format"],
    ["pasted over", "<p>one two</p>", ({ view, select }) => (select(1, 4), paste(view, "<p>a</p><p>b</p>")), "replace"],
  ];
  for (const [name, content, edit, kind] of edits) {
    current?.destroy();
    const editor = suggesting(content);
    edit(editor);
    expect(kinds(editor.view.state), name).toEqual([kind]);
  }
});

test("Enter and Tab are suggested too, not made", () => {
  const { view, press, select } = suggesting(({ doc, li, p, ul }) => doc(ul(li(p("One")), li(p("Two")))));
  const before = view.state.doc.textContent;
  select(4);
  press("Enter");
  expect(view.state.doc.textContent.replace(/\u200B/g, "")).toBe(before);
  expect(review.changesOf(view.state).length).toBeGreaterThan(0);
  const marked = review.changesOf(view.state).length;
  select(view.state.doc.content.size - 3);
  press("Tab");
  expect(review.changesOf(view.state).length).toBeGreaterThanOrEqual(marked);
});

test("accepting and rejecting give the made or unmade document", () => {
  // an editor accepts one and rejects another; the document is then as if each was made or never was
  const { view, type, select, run } = suggesting(({ doc, p }) => doc(p("Hello world")));
  select(6);
  type(" there");
  view.dispatch(view.state.tr.delete(17, 18));
  // Accepting and rejecting is for someone editing.
  mode.set("edit")(view.state, view.dispatch);
  const [insertion, deletion] = review.changesOf(view.state);
  expect(run(review.accept(insertion!.id))).toBe(true);
  expect(run(review.reject(deletion!.id))).toBe(true);
  expect(view.state.doc.textContent).toBe("Hello there world");
  expect(review.changesOf(view.state)).toEqual([]);
});

test("accept all and reject all", () => {
  const { view, type, select, run } = suggesting(({ doc, p }) => doc(p("Hello")));
  select(6);
  type("!");
  mode.set("edit")(view.state, view.dispatch);
  run(review.rejectAll);
  expect(view.state.doc.textContent).toBe("Hello");
  mode.set("suggest")(view.state, view.dispatch);
  select(6);
  type("?");
  mode.set("edit")(view.state, view.dispatch);
  run(review.acceptAll);
  expect(view.state.doc.textContent).toBe("Hello?");
  expect(review.changesOf(view.state)).toEqual([]);
});

test("settling one suggestion leaves the others", () => {
  // accepting or rejecting one suggestion settles that one alone, of any kind: a Turn into, a level, typed text
  const { view, run } = suggesting(({ doc, p }) => doc(p("one"), p("two"), p("three")));
  const { heading } = view.state.schema.nodes;
  view.dispatch(view.state.tr.setBlockType(6, 9, heading!, { level: 1 }));
  view.dispatch(view.state.tr.insertText("X", 2));
  view.dispatch(view.state.tr.setBlockType(12, 17, heading!, { level: 2 }));
  mode.set("edit")(view.state, view.dispatch);
  const suggested = view.state;
  const [typed, turned, leveled] = review.changesOf(suggested);
  expect(review.changesOf(suggested).map((c) => c.kind)).toEqual(["insert", "format", "format"]);
  const blocks = () => view.state.doc.content.content.map((block) => `${block.type.name}:${block.textContent}`);
  expect(run(review.reject(typed!.id))).toBe(true);
  expect(blocks()).toEqual(["paragraph:one", "heading:two", "heading:three"]);
  expect(run(review.reject(turned!.id))).toBe(true);
  expect(blocks()).toEqual(["paragraph:one", "paragraph:two", "heading:three"]);
  expect(review.changesOf(view.state).map((c) => c.id)).toEqual([leveled!.id]);
  view.updateState(suggested);
  expect(run(review.accept(turned!.id))).toBe(true);
  expect(review.changesOf(view.state).map((c) => c.id)).toEqual([typed!.id, leveled!.id]);
  expect(run(review.reject(leveled!.id))).toBe(true);
  expect(blocks()).toEqual(["paragraph:oXne", "heading:two", "paragraph:three"]);
});

test("code turned into a heading or item settles exactly", () => {
  // a code block turned into a heading and then split, or turned into a list item, is recorded and settles exactly
  const heading = ({ view }: ReturnType<typeof setup>) => view.dispatch(view.state.tr.setBlockType(1, 17, view.state.schema.nodes.heading!, { level: 1 }));
  const edits: [string, string, (editor: ReturnType<typeof setup>) => void][] = [
    ["Enter", "<pre><code>gamma beta gamma</code></pre><p>gamma</p>", (editor) => (heading(editor), editor.select(5), editor.press("Enter"))],
    ["Enter at the start", "<pre><code>gamma beta gamma</code></pre><p>gamma</p>", (editor) => (heading(editor), editor.select(1), editor.press("Enter"))],
    [
      "Turn into a bulleted list",
      "<ol><li><p>a</p><pre><code>b</code></pre></li><li><p>c</p></li></ol><pre><code>d</code></pre>",
      ({ view, run }) => {
        view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 0, view.state.doc.content.size - view.state.doc.lastChild!.nodeSize)));
        run(keepBlockSelection(blockTypesOf(view.state).find((type) => type.id === "bulleted-list")!.turnInto!));
      },
    ],
  ];
  for (const [name, content, edit] of edits) {
    current?.destroy();
    current = setup(
      [basicSetup(), suggestions({ generateId: () => `s${++id}` }), blockSelection({ marquee: false, announce: false }), mode({ mode: "suggest" })],
      content,
    );
    const before = current.view.state.doc;
    edit(current);
    const suggested = current.view.state;
    expect(suggested.doc.eq(before), name).toBe(false);
    review.rejectAll(inMode(suggested, "edit"), (tr) => expect(tr.doc.toString(), name).toBe(before.toString()));
    review.acceptAll(inMode(suggested, "edit"), (tr) => tr.doc.check());
  }
});

test("random suggestions settled one by one converge", () => {
  // random edits, then their suggestions settled one at a time in random order: rejecting each gives back the document, and accepting each what accepting all gives
  let seed = 9001;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const words = ["alpha", "beta", "gamma", "x"];
  const text = () => Array.from({ length: 1 + random(3) }, () => words[random(words.length)]).join(" ");
  const block = () =>
    [
      () => `<p>${text()}</p>`,
      () => `<h2>${text()}</h2>`,
      () => `<p><strong>${text()}</strong> ${text()}</p>`,
      () => `<ul><li><p>${text()}</p></li><li><p>${text()}</p></li></ul>`,
      () => `<blockquote><p>${text()}</p></blockquote>`,
      () => `<pre><code>${text()}</code></pre>`,
    ][random(6)]!();
  /** `state`'s suggestions settled one at a time by `settle`, in random order, each answering true and settling its own. */
  const oneByOne = (state: EditorState, settle: (id: string) => Command, where: string) => {
    for (let left = review.changesOf(state); left.length; left = review.changesOf(state)) {
      const { id } = left[random(left.length)]!;
      expect(settle(id)(state), `${where}: a dry run of ${id}`).toBe(true);
      expect(
        settle(id)(state, (tr) => void (state = state.apply(tr))),
        where,
      ).toBe(true);
      expect(
        review.changesOf(state).some((c) => c.id === id),
        `${where}: ${id} is still there`,
      ).toBe(false);
    }
    return state.doc;
  };
  for (let round = 0; round < 250; round++) {
    const html = Array.from({ length: 2 + random(3) }, block).join("");
    current?.destroy();
    const { view } = suggesting(html);
    const start = view.state.doc;
    const { schema } = view.state;
    for (let i = 0; i < 1 + random(5); i++) {
      const positions: number[] = [];
      view.state.doc.descendants((node, pos) => {
        if (node.isTextblock) for (let p = 0; p <= node.content.size; p++) positions.push(pos + 1 + p);
      });
      const [a = 1, b = 1] = [positions[random(positions.length)], positions[random(positions.length)]].sort((x = 0, y = 0) => x - y);
      const { tr } = view.state;
      const kind = random(7);
      if (kind === 0) tr.insertText("ny", a, b);
      else if (kind === 1) {
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, tr.doc.resolve(a).start())));
        deleteBackward(view.state, (made) => view.dispatch(history.isolate(made)));
        continue;
      } else if (kind === 2) tr.setBlockType(a, b, schema.nodes.heading!, { level: 1 });
      else if (kind === 3) {
        const range = tr.doc.resolve(a).blockRange(tr.doc.resolve(b));
        const target = range && liftTarget(range);
        if (range && target != null) tr.lift(range, target);
      } else if (kind === 4 && a < b) tr.removeMark(a, b, schema.marks.strong!);
      else if (kind === 5) tr.split(a);
      else if (kind === 6) tr.setBlockType(a, b, schema.nodes.code_block!);
      if (tr.docChanged) view.dispatch(history.isolate(tr));
    }
    const suggested = inMode(view.state, "edit");
    const where = `round ${round}: ${html} as ${view.state.doc}`;
    expect(oneByOne(suggested, review.reject, where).toString(), where).toBe(start.toString());
    let all = suggested.doc;
    review.acceptAll(suggested, (tr) => void (all = tr.doc));
    expect(oneByOne(suggested, review.accept, where).toString(), where).toBe(all.toString());
  }
});

test("suggest mode refuses accepts; undo removes suggestions", () => {
  const { view, type, select, run } = suggesting(({ doc, p }) => doc(p("Hello")));
  select(6);
  type("!");
  expect(run(review.acceptAll)).toBe(false);
  const [change] = review.changesOf(view.state);
  expect(change && run(review.accept(change.id))).toBe(false);
  expect(change && run(review.reject(change.id))).toBe(false);
  expect(kinds(view.state)).toEqual(["insert"]);
  undo(view.state, view.dispatch);
  expect(view.state.doc.textContent).toBe("Hello");
  expect(review.changesOf(view.state)).toEqual([]);
});

test("suggestions and peer edits reach each other as made", () => {
  // a suggestion reaches the other peer as it is, and another peer's edit reaches the suggester as made
  const extension = (editorMode: "edit" | "suggest") => [basicSetup(), suggestions(), mode({ mode: editorMode })];
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p("Hello")), { ada: extension("edit"), bo: extension("suggest") });
  const [ada, bo] = peers as [(typeof peers)[number], (typeof peers)[number]];
  bo.edit((s) => s.tr.insertText("!", 6));
  ada.edit((s) => s.tr.insertText("Oh, ", 1));
  sync();
  expect(ada.state.doc.textContent).toBe("Oh, Hello!");
  expect(bo.state.doc.toJSON()).toEqual(ada.state.doc.toJSON());
  // Bo's "!" is a suggestion on both; Ada's words are made.
  expect(review.changesOf(ada.state).map((s) => [s.kind, ada.state.doc.textBetween(s.from, s.to)])).toEqual([["insert", "!"]]);
  // Ada accepts it, and Bo's copy has it made too.
  ada.edit((s) => {
    let accepted = s.tr;
    review.acceptAll(s, (tr) => (accepted = tr));
    return accepted;
  });
  sync();
  expect(review.changesOf(bo.state)).toEqual([]);
  expect(bo.state.doc.textContent).toBe("Oh, Hello!");
});

test("the app's bookkeeping goes in as it is, not as a suggestion", () => {
  const { view } = suggesting(({ doc, p }) => doc(p("Hello world")));
  view.dispatch(mode.markBookkeeping(view.state.tr.insertText("!", 12)));
  expect(view.state.doc.textContent).toBe("Hello world!");
  expect(review.changesOf(view.state)).toEqual([]);
});

test("allowDocChange edits are still suggestions", () => {
  // an edit only let past the mode (allowDocChange) is still recorded as a suggestion
  const { view } = suggesting(({ doc, p }) => doc(p("Hello world")));
  view.dispatch(mode.allowDocChange(view.state.tr.insertText("!", 12)));
  expect(view.state.doc.textContent).toBe("Hello world!");
  expect(review.changesOf(view.state)).toHaveLength(1);
});

test("proposeEdit records a command's edit as a suggestion", () => {
  // proposeEdit records a command's edit as a suggestion in the edit mode, for someone to accept
  const { view, run } = (current = setup([basicSetup(), suggestions(), mode({ mode: "edit" })], ({ doc, p }) => doc(p("Hello"))));
  const typeBang: Parameters<typeof suggestions.propose>[0] = (state, dispatch) => {
    dispatch?.(state.tr.insertText("!", 6));
    return true;
  };
  expect(run(suggestions.propose(typeBang))).toBe(true);
  expect(review.changesOf(view.state).map((c) => [c.kind, c.source, view.state.doc.textBetween(c.from, c.to)])).toEqual([["insert", "suggestion", "!"]]);
  // An edit made directly stays an edit.
  run(typeBang);
  expect(review.changesOf(view.state)).toHaveLength(1);
  run(review.rejectAll);
  expect(view.state.doc.textContent).toBe("Hello!");
  expect(review.changesOf(view.state)).toEqual([]);
});

test("proposeEdit needs suggestions", () => {
  const { run } = (current = setup(basicSetup(), ({ doc, p }) => doc(p("Hello"))));
  expect(run(suggestions.propose((state, dispatch) => (dispatch?.(state.tr.insertText("!", 6)), true)))).toBe(false);
});

test("random cross-block suggestions record and settle", () => {
  // random edits across blocks in the suggest mode (typing, deletes, marks, splits, wraps, dividers, pastes) are all recorded and never throw; rejecting them all gives back the document, and accepting them all leaves no marks
  let seed = 31337;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const words = ["alpha", "beta", "gamma", "one", "two", "x"];
  const text = () => Array.from({ length: 1 + random(3) }, () => words[random(words.length)]).join(" ");
  const block = () =>
    [
      () => `<p>${text()}</p>`,
      () => `<h2>${text()}</h2>`,
      () => `<ul><li><p>${text()}</p></li><li><p>${text()}</p></li></ul>`,
      () => `<blockquote><p>${text()}</p></blockquote>`,
    ][random(4)]!();
  const marked = (doc: Node) => {
    let found = false;
    doc.descendants((node) => void (found ||= node.marks.some((mark) => ["insertion", "deletion", "modification"].includes(mark.type.name))));
    return found;
  };
  /** `state` with every suggestion settled by `command`, in the edit mode. */
  const settled = (state: EditorState, command: Command) => {
    let doc = state.doc;
    command(inMode(state, "edit"), (tr) => void (doc = tr.doc));
    return doc;
  };
  let [recorded, refused] = [0, 0];
  for (let round = 0; round < 300; round++) {
    const html = Array.from({ length: 2 + random(4) }, block).join("");
    current?.destroy();
    const { view, run } = suggesting(html);
    const start = view.state.doc;
    for (let i = 0; i < 1 + random(5); i++) {
      const positions: number[] = [];
      view.state.doc.descendants((node, pos) => {
        if (node.isTextblock) for (let p = 0; p <= node.content.size; p++) positions.push(pos + 1 + p);
      });
      const [a = 1, b = 1] = [positions[random(positions.length)], positions[random(positions.length)]].sort((x = 0, y = 0) => x - y);
      const { tr, schema } = view.state;
      const paragraph = (text: string) => schema.nodes.paragraph!.create(null, schema.text(text));
      const $a = tr.doc.resolve(a);
      const kind = random(7);
      try {
        if (kind === 0) tr.insertText("new ", a);
        else if (kind === 1 && a < b) tr.delete(a, b);
        else if (kind === 2 && a < b) tr.addMark(a, b, schema.marks.strong!.create());
        else if (kind === 3) tr.split(a);
        else if (kind === 4) {
          const range = $a.blockRange();
          const wrapping = range && findWrapping(range, schema.nodes.bullet_list!);
          if (range && wrapping) tr.wrap(range, wrapping);
        } else if (kind === 5) tr.insert($a.after(), schema.nodes.horizontal_rule!.create());
        else if (kind === 6) tr.replace(a, b, new Slice(Fragment.from([paragraph("pasted"), paragraph("text")]), 1, 1));
      } catch {
        continue;
      }
      if (!tr.docChanged) continue;
      const before = view.state.doc;
      view.dispatch(history.isolate(tr));
      const { selection } = view.state;
      if (view.state.doc.eq(before) && selection instanceof NodeSelection && selection.node.marks.some((mark) => mark.type.name === "deletion")) {
        refused++;
        continue;
      }
      recorded++;
      // Accepting gives what the edit made, as the edit mode would have it.
      expect(
        settled(view.state, review.acceptAll).eq(
          settled(view.state.apply(mode.allowDocChange(view.state.tr.replaceWith(0, view.state.doc.content.size, tr.doc.content))), review.acceptAll),
        ),
        `round ${round}: accepted ${kind} ${a}-${b} on ${before}`,
      ).toBe(true);
    }
    mode.set("edit")(view.state, view.dispatch);
    const suggested = view.state;
    const where = `round ${round}: ${html}`;
    run(review.rejectAll);
    expect(view.state.doc.eq(start), `${where}, rejected: ${view.state.doc}`).toBe(true);
    view.updateState(suggested);
    run(review.acceptAll);
    expect(marked(view.state.doc), where).toBe(false);
  }
  // Only edits inside a block already struck out are refused: the random places land in one often,
  // as struck blocks pile up over a round.
  expect(refused).toBeLessThan(recorded / 4);
});

test("whole-block edits are suggested as replaced blocks", () => {
  // an edit of whole blocks is suggested as the blocks replaced: rejecting gives them back as they were, accepting makes the edit
  type Editor = ReturnType<typeof setup>;
  const edits: [string, string, (editor: Editor) => void][] = [
    ["three paragraphs pasted mid-line", "<p>Hello world</p>", ({ view, select }) => (select(6), paste(view, "<p>one</p><p>two</p><p>three</p>"))],
    ["three lines of plain text pasted", "<p>Hello world</p>", ({ view, select }) => (select(6), paste(view, "", "one\n\ntwo\n\nthree"))],
    ["paragraphs pasted into an empty line", "<p>Hello</p><p></p>", ({ view, select }) => (select(8), paste(view, "<p>one</p><p>two</p><p>three</p>"))],
    ["a heading pasted mid-line", "<p>Hello world</p>", ({ view, select }) => (select(6), paste(view, "<h2>Title</h2>"))],
    ["- typed at a line's start", "<p></p>", ({ type, select }) => (select(1), type("- "))],
    ["# typed at a line's start", "<p></p>", ({ type, select }) => (select(1), type("# "))],
    ["the bulleted list key", "<p>Hello</p>", ({ press, select }) => (select(3), press("Mod-Shift-8"))],
    [
      "a divider inserted",
      "<p>Hello</p>",
      ({ view, select }) => (select(6), view.dispatch(view.state.tr.replaceSelectionWith(view.state.schema.nodes.horizontal_rule!.create()))),
    ],
    ["Enter mid-line", "<p>Hello</p>", ({ press, select }) => (select(3), press("Enter"))],
    ["Backspace joining two lines", "<p>Hello</p><p>world</p>", ({ press, select }) => (select(8), press("Backspace"))],
    [
      "a selected block deleted",
      "<p>Hello</p><p>world</p><p>x</p>",
      ({ view, press }) => (view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 7))), press("Backspace")),
    ],
    [
      "a word made bold",
      "<p>Hello world</p>",
      ({ view, press }) => (view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6))), press("Mod-b")),
    ],
    [
      "bold across two lines",
      "<p>Hello</p><p>world</p>",
      ({ view, press }) => (view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3, 10))), press("Mod-b")),
    ],
    ["Tab in a list", "<ul><li><p>One</p></li><li><p>Two</p></li></ul>", ({ press, select }) => (select(11), press("Tab"))],
    [
      "Shift-Tab on a nested item with items under it",
      "<ul><li><p>a</p><ul><li><p>b</p></li><li><p>c</p><ul><li><p>d</p></li></ul></li><li><p>e</p></li></ul></li></ul>",
      ({ view, press, select }) => (select(start(view, "c") + 1), press("Shift-Tab")),
    ],
    ["typing in a code block", "<pre><code>let a = 1</code></pre>", ({ type, select }) => (select(5), type("XYZ"))],
    ["Backspace in a code block", "<pre><code>let a = 1</code></pre>", ({ view }) => view.dispatch(view.state.tr.delete(2, 3))],
    [
      "Enter, then Backspace joining the lines again",
      "<p>hello world</p>",
      ({ view, press, select }) => (select(6), press("Enter"), select(start(view, " world")), press("Backspace")),
    ],
    [
      "Enter in a second paragraph, then Backspace joining its first half to the paragraph before",
      "<p>one</p><p>hello world</p>",
      ({ view, press, select }) => (select(11), press("Enter"), select(start(view, "hello")), press("Backspace")),
    ],
  ];
  for (const [name, content, edit] of edits) {
    const made = setup([basicSetup(), mode({ mode: "edit" })], content);
    edit(made);
    const expected = made.view.state.doc;
    made.destroy();
    current?.destroy();
    const editor = suggesting(content);
    const { view, run } = editor;
    const before = view.state.doc;
    edit(editor);
    expect(view.state.doc.eq(before), `${name} changed nothing`).toBe(false);
    expect(review.changesOf(view.state).length, name).toBeGreaterThan(0);
    mode.set("edit")(view.state, view.dispatch);
    const suggested = view.state;
    expect(run(review.rejectAll), name).toBe(true);
    expect(view.state.doc.toString(), `${name}, rejected`).toBe(before.toString());
    view.updateState(suggested);
    expect(run(review.acceptAll), name).toBe(true);
    expect(view.state.doc.toString(), `${name}, accepted`).toBe(expected.toString());
  }
});

test("proposeEdit's dry run and run agree on whole blocks", () => {
  const { view, run } = (current = setup([basicSetup(), suggestions(), mode({ mode: "edit" })], ({ doc, p }) => doc(p("Hello"))));
  const divider: Parameters<typeof suggestions.propose>[0] = (state, dispatch) => {
    dispatch?.(state.tr.insert(state.doc.content.size, state.schema.nodes.horizontal_rule!.create()));
    return true;
  };
  expect(suggestions.propose(divider)(view.state)).toBe(true);
  const before = view.state.doc;
  expect(run(suggestions.propose(divider))).toBe(true);
  expect(view.state.doc.eq(before)).toBe(false);
  expect(kinds(view.state)).toEqual(["insert"]);
  run(review.rejectAll);
  expect(view.state.doc.eq(before)).toBe(true);
});

test("Turn into any type suggests, rejects and accepts", () => {
  // Turn into any type is suggested, rejected back to what it was and accepted as made
  const content = "<p>one</p><p>beta</p>";
  const types = blockTypesOf(setup([basicSetup(), suggestions(), mode({ mode: "suggest" })], content).view.state).filter((type) => type.turnInto);
  expect(types.length).toBeGreaterThan(10);
  for (const { id, turnInto } of types) {
    const made = setup([basicSetup(), mode({ mode: "edit" })], content);
    made.select(7);
    made.run(turnInto!);
    const expected = made.view.state.doc;
    made.destroy();
    current?.destroy();
    const { view, run, select } = suggesting(content);
    const before = view.state.doc;
    select(7);
    // The two editors' schemas differ, so their documents compare as text.
    const same = expected.toString() === before.toString();
    expect(run(turnInto!), id).toBe(!same);
    if (same) continue;
    expect(view.state.doc.eq(before), `${id} changed nothing`).toBe(false);
    mode.set("edit")(view.state, view.dispatch);
    const suggested = view.state;
    run(review.rejectAll);
    expect(view.state.doc.toString(), `${id}, rejected`).toBe(before.toString());
    view.updateState(suggested);
    run(review.acceptAll);
    expect(view.state.doc.toString(), `${id}, accepted`).toBe(expected.toString());
  }
});

test("an edit inside a struck block is refused", () => {
  // an edit inside a block struck out is refused, the block selected to show why; accepting and rejecting are as before it
  const { view, type, select, run } = suggesting(({ doc, p }) => doc(p("hello world"), p("next")));
  select(6);
  paste(view, "<p>one</p><p>two</p>");
  const struck = view.state.doc.firstChild!;
  expect(struck.marks.map((mark) => mark.type.name)).toEqual(["deletion"]);
  const suggested = view.state.doc;
  select(3);
  type("X");
  expect(view.state.doc.eq(suggested)).toBe(true);
  expect(view.state.selection instanceof NodeSelection && view.state.selection.node === struck).toBe(true);
  select(3);
  view.dispatch(view.state.tr.addMark(2, 4, view.state.schema.marks.strong!.create()));
  expect(view.state.doc.eq(suggested)).toBe(true);
  expect(view.state.selection instanceof NodeSelection && view.state.selection.node === struck).toBe(true);
  // A mark from inside it over what follows formats what follows only.
  view.dispatch(view.state.tr.addMark(2, view.state.doc.content.size - 2, view.state.schema.marks.strong!.create()));
  expect(view.state.doc.eq(suggested)).toBe(false);
  expect(view.state.doc.firstChild!.eq(struck)).toBe(true);
  mode.set("edit")(view.state, view.dispatch);
  run(review.acceptAll);
  expect(view.state.doc.textContent).toBe("Helloonetwo worldnext".replace("Hello", "hello"));
});

test("a mark over pasted blocks is recorded once in each", () => {
  const { view, select, press, run } = suggesting(({ doc, p }) => doc(p("one"), p("two")));
  select(9);
  paste(view, Array.from({ length: 8 }, (_, i) => `<p>line ${i}</p>`).join(""));
  const pasted = view.state.doc;
  select(1, pasted.content.size - 1);
  press("Mod-b");
  // In place, as a format, not the blocks struck and inserted again.
  expect(view.state.doc.firstChild!.marks).toEqual([]);
  mode.set("edit")(view.state, view.dispatch);
  const suggested = view.state;
  run(review.acceptAll);
  view.state.doc.forEach((block) => {
    expect(block.firstChild!.marks.map((mark) => mark.type.name)).toEqual(["strong"]);
  });
  view.updateState(suggested);
  run(review.rejectAll);
  expect(view.state.doc.toString()).toBe('doc(paragraph("one"), paragraph("two"))');
});

test("a paragraph after a struck one can't become a heading", () => {
  // a list item's paragraph after a struck one can't be turned into a heading, as the item, settled, couldn't start with one
  const { view, select } = suggesting(({ doc, li, p, ul }) => doc(ul(li(p("gone")))));
  const { schema } = view.state;
  const [deleted, inserted] = [schema.marks.deletion!.create({ id: "a" }), schema.marks.insertion!.create({ id: "a" })];
  const item = schema.nodes.list_item!.create(null, [
    schema.nodes.paragraph!.create(null, schema.text("gone"), [deleted]),
    schema.nodes.paragraph!.create(null, schema.text("new"), [inserted]),
  ]);
  view.dispatch(mode.markBookkeeping(view.state.tr.replaceWith(1, view.state.doc.content.size - 1, item)));
  const suggested = view.state.doc;
  select(10);
  view.dispatch(view.state.tr.setBlockType(10, 10, schema.nodes.heading!, { level: 1 }));
  expect(view.state.doc.eq(suggested)).toBe(true);
});

test("a paste over a split line takes both halves", () => {
  // a paste over the second half of a line Return parted, with a block suggested between the halves, takes both halves along
  const { view, select, run } = suggesting(({ doc, p }) => doc(p("x")));
  const { schema } = view.state;
  const inserted = (id: string) => [schema.marks.insertion!.create({ id })];
  const paragraph = (...content: Node[]) => schema.nodes.paragraph!.create(null, content);
  // "A quote" parted after "A ", then a line suggested between the halves.
  const quote = schema.nodes.blockquote!.create(null, [
    paragraph(schema.text("A "), schema.text("\u200B", inserted("break"))),
    schema.nodes.paragraph!.create(null, schema.text("mid"), inserted("mid")),
    paragraph(schema.text("\u200B", inserted("break")), schema.text("quote")),
  ]);
  view.dispatch(mode.markBookkeeping(view.state.tr.replaceWith(0, view.state.doc.content.size, [quote, paragraph(schema.text("end"))])));
  select(start(view, "quote") + 1, start(view, "quote") + 6);
  paste(view, "<p>x</p><p>y</p>");
  mode.set("edit")(view.state, view.dispatch);
  const suggested = view.state;
  run(review.acceptAll);
  expect(view.state.doc.toString()).toBe('doc(blockquote(paragraph("A "), paragraph("mid"), paragraph("x"), paragraph("y")), paragraph("end"))');
  view.updateState(suggested);
  run(review.rejectAll);
  expect(view.state.doc.toString()).toBe('doc(blockquote(paragraph("A quote")), paragraph("end"))');
});

test("an edit reaching into a struck block is refused", () => {
  // an edit reaching into a struck block, a join or a range ending in it, is refused, so accepting never brings the struck text back
  const edits: [string, (editor: ReturnType<typeof setup>) => void][] = [
    ["Delete at the end of the block before", ({ view, select, press }) => (select(4), press("Delete") || view.dispatch(view.state.tr.delete(4, 5)))],
    ["a range from the block before into it, deleted", ({ view }) => view.dispatch(view.state.tr.delete(2, 7))],
  ];
  for (const [name, edit] of edits) {
    current?.destroy();
    const editor = suggesting(({ doc, p }) => doc(p("one"), p("two"), p("three")));
    const { view, select, run } = editor;
    select(7);
    paste(view, "<p>X</p><p>Y</p>");
    const suggested = view.state.doc;
    const struck = suggested.child(1);
    expect(
      struck.marks.map((mark) => mark.type.name),
      name,
    ).toEqual(["deletion"]);
    edit(editor);
    expect(view.state.doc.eq(suggested), name).toBe(true);
    expect(view.state.selection instanceof NodeSelection && view.state.selection.node === struck, name).toBe(true);
    mode.set("edit")(view.state, view.dispatch);
    run(review.acceptAll);
    expect(view.state.doc.textContent, name).toBe("onetXYwothree");
  }
});

test("a range edit over a struck block keeps the block", () => {
  // a range edit over a whole struck block leaves it as it is and records the rest: deleting, typing or pasting over it, Select All and Delete, a mark
  type Editor = ReturnType<typeof setup>;
  // Each over the same range of `<p>one</p><p>three</p>`, `two` struck between them or not there.
  const edits: [string, (editor: Editor, from: number, to: number) => void][] = [
    ["deleted", ({ view, select, press }, from, to) => (select(from, to), press("Backspace") || view.dispatch(view.state.tr.deleteSelection()))],
    ["typed over", ({ type, select }, from, to) => (select(from, to), type("X"))],
    ["pasted over", ({ view, select }, from, to) => (select(from, to), paste(view, "<p>a</p><p>b</p>"))],
    [
      "Select All and Delete",
      ({ view, press }) => (
        view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc))), press("Backspace") || view.dispatch(view.state.tr.deleteSelection())
      ),
    ],
    ["made bold", ({ press, select }, from, to) => (select(from - 1, to + 1), press("Mod-b"))],
  ];
  for (const [name, edit] of edits) {
    const made = setup([basicSetup(), mode({ mode: "edit" })], ({ doc, p }) => doc(p("one"), p("three")));
    edit(made, 2, made.view.state.doc.content.size - 2);
    const expected = made.view.state.doc.toString();
    made.destroy();
    current?.destroy();
    const editor = suggesting(({ doc, p }) => doc(p("one"), p("two"), p("three")));
    const { view, run } = editor;
    view.dispatch(view.state.tr.delete(5, 10));
    const struck = view.state;
    const [strike] = review.changesOf(struck);
    edit(editor, 2, view.state.doc.content.size - 2);
    expect(view.state.doc.eq(struck.doc), `${name} changed nothing`).toBe(false);
    mode.set("edit")(view.state, view.dispatch);
    const suggested = view.state;
    const recorded = review.changesOf(suggested).filter((c) => c.id !== strike!.id);
    expect(recorded.length, name).toBeGreaterThan(0);
    // Its suggestions rejected, the struck block is as it was, struck still.
    for (const { id } of recorded) expect(run(review.reject(id)), name).toBe(true);
    expect(view.state.doc.toString(), `${name}, rejected`).toBe(struck.doc.toString());
    expect(review.changesOf(view.state), name).toEqual(review.changesOf(struck));
    view.updateState(suggested);
    run(review.acceptAll);
    expect(view.state.doc.toString(), `${name}, accepted`).toBe(expected);
  }
});

test("joins into code leave struck text out", () => {
  // a join into a code block, which can't mark its text, leaves struck text out, and typing over a range that can't close up goes on after what was typed
  const edits: [string, string, (editor: ReturnType<typeof setup>) => void, (editor: ReturnType<typeof setup>) => void][] = [
    [
      "Delete at a code block's end, before a block whose text is struck",
      "<pre><code>x</code></pre><h2>y</h2><p>z</p>",
      ({ view }) => view.dispatch(view.state.tr.delete(4, 5)),
      ({ view, select, press }) => (select(2), press("Delete") || view.dispatch(view.state.tr.delete(2, 4))),
    ],
    [
      "typing from a code block into text with a suggestion in it",
      "<pre><code>ab</code></pre><p>cd</p>",
      ({ type, select }) => (select(7), type("X")),
      ({ type, select }) => (select(2, 6), type("new")),
    ],
  ];
  for (const [name, content, suggest, edit] of edits) {
    current?.destroy();
    const editor = suggesting(content);
    suggest(editor);
    const made = setup([basicSetup(), mode({ mode: "edit" })], ({ doc, p }) => doc(p()));
    let accepted = editor.view.state.doc;
    review.acceptAll(inMode(editor.view.state, "edit"), (tr) => void (accepted = tr.doc));
    made.view.dispatch(made.view.state.tr.replaceWith(0, made.view.state.doc.content.size, made.view.state.schema.nodeFromJSON(accepted.toJSON()).content));
    edit(editor);
    edit(made);
    mode.set("edit")(editor.view.state, editor.view.dispatch);
    editor.run(review.acceptAll);
    expect(editor.view.state.doc.textContent, name).toBe(made.view.state.doc.textContent);
    made.destroy();
  }
});

test("an edit inside a list with a suggested type settles", () => {
  // an edit beside a list whose type change is suggested, inside it, records without throwing and settles exactly
  const { view, select, type, press, run } = suggesting(({ doc, hr, li, p, ul }) => doc(hr(), ul(li(p("alpha")), li(p("alpha one gamma")))));
  const before = view.state.doc;
  select(13);
  type("> ");
  select(13);
  press("Enter");
  select(36);
  type("1. ");
  select(32);
  expect(() => press("Delete") || view.dispatch(view.state.tr.delete(32, 33))).not.toThrow();
  mode.set("edit")(view.state, view.dispatch);
  const suggested = view.state;
  run(review.rejectAll);
  expect(view.state.doc.toString()).toBe(before.toString());
  view.updateState(suggested);
  run(review.acceptAll);
  let marked = false;
  view.state.doc.descendants((node) => void (marked ||= node.marks.some((mark) => ["insertion", "deletion", "modification"].includes(mark.type.name))));
  expect(marked).toBe(false);
});

test("accepted suggest-mode chains match edit mode", () => {
  // a chain of edits in the suggest mode, accepted, gives what the same chain gives in the edit mode: exactly, or beside a struck block the same text in the same blocks, but for joins left undone
  let seed = 0;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const words = ["alpha", "beta", "gamma", "one", "two", "x"];
  const text = () => Array.from({ length: 1 + random(3) }, () => words[random(words.length)]).join(" ");
  const block = () =>
    [
      () => `<p>${text()}</p>`,
      () => `<h2>${text()}</h2>`,
      () => `<ul><li><p>${text()}</p></li><li><p>${text()}</p></li></ul>`,
      () => `<blockquote><p>${text()}</p></blockquote>`,
      () => `<pre><code>${text()}</code></pre>`,
    ][random(5)]!();
  type Editor = ReturnType<typeof setup>;
  // Keys whose effect depends on the blocks around (Enter, the input rules) act otherwise beside a
  // struck block, which the edit mode doesn't have; these act the same.
  const edits: ((editor: Editor, from: number, to: number) => unknown)[] = [
    ({ type }) => type("new "),
    ({ view }, from, to) => view.dispatch(view.state.tr.delete(from, to)),
    ({ press }) => press("Delete"),
    ({ press }) => press("Mod-b"),
    ({ view }) => paste(view, "<p>pasted</p><p>text</p>"),
    ({ view, select, press }, from) => {
      select(from);
      view.dispatch(view.state.tr.setBlockType(from, from, view.state.schema.nodes.heading!, { level: 1 }));
      press("Enter");
    },
  ];
  const settled = (state: EditorState) => {
    let tr = state.tr;
    review.acceptAll(inMode(state, "edit"), (made) => void (tr = made));
    return tr;
  };
  /**
   * `doc`'s textblocks, by type, each character of their text with its marks but whitespace:
   * ProseMirror's toggleMark leaves whitespace at a selection's ends unmarked, judged by the text
   * node there, and suggestions part text into more nodes.
   */
  const blocksOf = (doc: Node) => {
    const blocks: { type: string; listed: boolean; chars: string[] }[] = [];
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true;
      const chars: string[] = [];
      node.forEach((child) => {
        for (const char of child.text ?? "") chars.push(/\s/.test(char) ? char : `${char}${child.marks.map((mark) => mark.type.name).join("+")}`);
      });
      const $pos = doc.resolve(pos);
      blocks.push({ type: `${node.type.name}${node.attrs.level ?? ""}`, listed: $pos.depth > 0 && $pos.parent.type.name === "list_item", chars });
      return false;
    });
    return blocks;
  };
  /**
   * Whether `got`'s textblocks are `want`'s but as the review README allows beside a struck block:
   * in a list `want` took them out of, as the list's paragraph, or parted where `want` joined them.
   */
  const partedAlike = (got: Node, want: Node) => {
    const [a, b] = [blocksOf(got), blocksOf(want)];
    let i = 0;
    for (const block of b) {
      const first = a[i++];
      if (!first || (first.type !== block.type && !(first.listed && !block.listed && first.type === "paragraph"))) return false;
      let chars = first.chars;
      while (chars.length < block.chars.length && i < a.length) chars = [...chars, ...a[i++]!.chars];
      if (chars.join(" ") !== block.chars.join(" ")) return false;
    }
    return i === a.length;
  };
  let [made, refused, laidOut] = [0, 0, 0];
  for (let round = 0; round < 1000; round++) {
    // Twenty seeds, fifty rounds each.
    if (round % 50 === 0) seed = 4242 + round;
    const html = Array.from({ length: 2 + random(4) }, block).join("");
    const edited = setup([basicSetup(), mode({ mode: "edit" })], html);
    current?.destroy();
    const suggested = suggesting(html);
    for (let i = 0; i < 1 + random(6); i++) {
      const accepted = settled(suggested.view.state);
      // Places in text the edit mode has too: in a block not struck, at the same offset of the same text.
      const live: number[] = [];
      suggested.view.state.doc.descendants((node, pos) => {
        if (!node.isTextblock) return true;
        for (let offset = 0; offset <= node.content.size; offset++) {
          const { pos: at, deleted } = accepted.mapping.mapResult(pos + 1 + offset);
          const $at = !deleted && at <= edited.view.state.doc.content.size ? edited.view.state.doc.resolve(at) : null;
          if ($at?.parent.isTextblock && $at.parent.textContent === node.textContent && $at.parentOffset === offset) live.push(pos + 1 + offset);
        }
        return false;
      });
      if (!live.length) break;
      const [from = 0, to = 0] = [live[random(live.length)], live[random(live.length)]].sort((a = 0, b = 0) => a - b);
      const edit = edits[random(edits.length)]!;
      const before = suggested.view.state.doc;
      suggested.select(from, to);
      edited.select(accepted.mapping.map(from), accepted.mapping.map(to));
      edit(suggested, from, to);
      const { selection } = suggested.view.state;
      if (suggested.view.state.doc.eq(before) && selection instanceof NodeSelection && selection.node.marks.some((mark) => mark.type.name === "deletion")) {
        refused++;
        continue;
      }
      edit(edited, accepted.mapping.map(from), accepted.mapping.map(to));
      made++;
      const [got, want] = [settled(suggested.view.state).doc, edited.view.state.doc];
      const where = `round ${round}, edit ${i} on ${html}: ${before}`;
      let struck = false;
      before.descendants((node) => !(struck ||= node.isBlock && node.marks.some((mark) => mark.type.name === "deletion")));
      if (!struck || got.toString() === want.toString()) expect(got.toString(), where).toBe(want.toString());
      else {
        // Beside a struck block, a list keeps the items it was in, and a join across one is left
        // undone, as the review README says.
        expect(partedAlike(got, want), `${where}: ${got} for ${want}`).toBe(true);
        laidOut++;
      }
    }
    edited.destroy();
  }
  expect(made).toBeGreaterThan(2000);
  expect(refused).toBeLessThan(made / 4);
  expect(laidOut).toBeLessThan(made / 50);
  // A fixed number of seeded runs, with no time limit to fail it on a loaded machine (vitest.shared.ts).
}, 0);

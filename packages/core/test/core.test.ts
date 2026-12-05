import { InputRule, undoInputRule } from "prosemirror-inputrules";
import { TextSelection } from "prosemirror-state";
import { describe, expect, expectTypeOf, test } from "vitest";
import {
  Priority,
  type TypingOf,
  createEditor,
  defineCommands,
  defineInputRule,
  defineKeymap,
  defineMarks,
  defineNodeAttr,
  defineNodes,
  definePlugin,
  flatten,
  isMarkActive,
  setBlockType,
  toggleMark,
  union,
  withPriority,
} from "../src";

const doc = () => defineNodes({ doc: { content: "block+" } });
const text = () => defineNodes({ text: { group: "inline" } });
const paragraph = () => defineNodes({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } });
const heading = () =>
  defineNodes({
    heading: {
      attrs: { level: { default: 1 } },
      content: "inline*",
      group: "block",
      parseDOM: [1, 2, 3].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0],
    },
  });
const bold = () =>
  union(
    defineMarks({ bold: { parseDOM: [{ tag: "strong" }], toDOM: () => ["strong", 0] } }),
    defineCommands({ toggleBold: () => toggleMark("bold") }),
    defineKeymap({ "Mod-b": toggleMark("bold") }),
  );
const basics = () => union(doc(), text(), paragraph(), heading(), bold());

/** Type into an editor as a person would, through its input handlers. */
function type(editor: ReturnType<typeof createEditor>, chars: string) {
  const view = editor.view!;
  for (const ch of chars) {
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)));
    if (!handled) view.dispatch(view.state.tr.insertText(ch, from, to));
  }
}

describe("createEditor", () => {
  test("assembles the schema from the node and mark extensions present", () => {
    const editor = createEditor({ extension: basics() });
    expect(Object.keys(editor.schema.nodes)).toEqual(["doc", "text", "paragraph", "heading"]);
    expect(Object.keys(editor.schema.marks)).toEqual(["bold"]);
    expect(editor.schema.topNodeType.name).toBe("doc");
    // The first block is the default one: a new document is a paragraph.
    expect(editor.state.doc.toString()).toBe("doc(paragraph)");
  });

  test("a higher-priority node comes first in its group, so it is the default block", () => {
    const editor = createEditor({ extension: union(doc(), text(), paragraph(), withPriority(heading(), Priority.high)) });
    expect(editor.state.doc.toString()).toBe("doc(heading)");
  });

  test("the first definition of a name wins, so an app can replace an extension's node", () => {
    const mine = defineNodes({ paragraph: { content: "inline*", group: "block", toDOM: () => ["div", { class: "mine" }, 0] } });
    const editor = createEditor({ extension: union(withPriority(mine, Priority.high), basics()) });
    expect(editor.schema.nodes.paragraph!.spec.toDOM!(editor.schema.nodes.paragraph!.create())).toEqual(["div", { class: "mine" }, 0]);
  });

  test("without a doc or text node it says which extension is missing", () => {
    expect(() => createEditor({ extension: union(text(), paragraph()) })).toThrow(/defineDoc/);
    expect(() => createEditor({ extension: union(doc(), paragraph()) })).toThrow(/defineText/);
  });

  test("starts from HTML, JSON or a node", () => {
    const editor = createEditor({ extension: basics(), defaultContent: "<h2>Plan</h2><p>a <strong>bold</strong> step</p>" });
    expect(editor.state.doc.toString()).toBe('doc(heading("Plan"), paragraph("a ", bold("bold"), " step"))');
    const again = createEditor({ extension: basics(), defaultContent: editor.state.doc.toJSON() });
    // Another editor has its own schema, so compare the content, not the nodes.
    expect(again.state.doc.toJSON()).toEqual(editor.state.doc.toJSON());
  });
});

describe("priority", () => {
  test("higher runs first; within a priority, the order given", () => {
    const order = (e: Parameters<typeof flatten>[0]) => flatten(e).map((f) => (f.kind === "keymap" ? Object.keys(f.keys)[0] : f.kind));
    const k = (key: string) => defineKeymap({ [key]: () => true });
    expect(order(union(k("a"), withPriority(k("b"), Priority.high), k("c"), withPriority(k("d"), Priority.low)))).toEqual(["b", "a", "c", "d"]);
    // A union's priority is its children's, unless they set their own.
    expect(order(union(k("a"), withPriority(union(k("b"), withPriority(k("c"), Priority.lowest)), Priority.highest)))).toEqual(["b", "a", "c"]);
  });

  test("a key handled by a higher extension never reaches a lower one", () => {
    const seen: string[] = [];
    const editor = createEditor({
      extension: union(
        basics(),
        defineKeymap({ Enter: () => (seen.push("low"), true) }),
        withPriority(defineKeymap({ Enter: () => (seen.push("high"), true) }), Priority.high),
      ),
    });
    const view = editor.mount(document.createElement("div"));
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Enter" })));
    expect(seen).toEqual(["high"]);
    editor.unmount();
  });
});

describe("commands", () => {
  test("are typed, run on the mounted view, and `can` checks without running", () => {
    const editor = createEditor({ extension: basics(), defaultContent: "<p>hello</p>" });
    expect(editor.commands.toggleBold()).toBe(false); // no view yet
    const view = editor.mount(document.createElement("div"));
    expect(editor.view).toBe(view);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
    expect(editor.can.toggleBold()).toBe(true);
    expect(isMarkActive(editor.state, "bold")).toBe(false);
    expect(editor.commands.toggleBold()).toBe(true);
    expect(isMarkActive(editor.state, "bold")).toBe(true);
    expect(editor.exec(setBlockType("heading", { level: 2 }))).toBe(true);
    expect(editor.state.doc.toString()).toBe('doc(heading(bold("hello")))');
    editor.unmount();
    expect(editor.view).toBe(null);
    // @ts-expect-error: no such command
    editor.commands.toggleItalic;
  });

  test("a command for a type the editor doesn't have doesn't apply", () => {
    const editor = createEditor({ extension: basics() });
    editor.mount(document.createElement("div"));
    expect(editor.exec(toggleMark("italic"))).toBe(false);
    editor.unmount();
  });
});

describe("input rules", () => {
  test("every extension's rules share one plugin, so undoInputRule takes any back", () => {
    const editor = createEditor({
      extension: union(
        basics(),
        defineInputRule(
          ({ schema }) => new InputRule(/^#\s$/, (state, _m, start, end) => state.tr.delete(start, end).setBlockType(start, start, schema.nodes.heading!)),
        ),
        defineInputRule(new InputRule(/->$/, "→")),
      ),
    });
    expect(editor.plugins.filter((p) => (p.spec as { isInputRules?: boolean }).isInputRules)).toHaveLength(1);
    editor.mount(document.createElement("div"));
    type(editor, "# ");
    expect(editor.state.doc.toString()).toBe("doc(heading)");
    expect(editor.exec(undoInputRule)).toBe(true);
    expect(editor.state.doc.toString()).toBe('doc(paragraph("# "))');
    type(editor, "a->");
    expect(editor.state.doc.textContent).toBe("# a→");
    editor.unmount();
  });
});

describe("node attributes", () => {
  test("another extension adds an attribute, read from and written to the DOM", () => {
    const align = defineNodeAttr({
      type: "paragraph",
      attr: "align",
      default: null,
      toDOM: (v) => ({ style: `text-align: ${v}` }),
      parseDOM: (dom) => dom.style.textAlign || null,
    });
    const id = defineNodeAttr({ type: "*", attr: "id", default: null, toDOM: "data-id" });
    const editor = createEditor({
      extension: union(basics(), align, id),
      defaultContent: '<p style="text-align: center" data-id="a">x</p><h1 data-id="b">y</h1>',
    });
    const [p, h] = [editor.state.doc.child(0), editor.state.doc.child(1)];
    expect(p.attrs).toEqual({ align: "center", id: "a" });
    expect(h.attrs).toEqual({ level: 1, id: "b" });
    const view = editor.mount(document.createElement("div"));
    expect(view.dom.innerHTML).toBe('<p style="text-align: center;" data-id="a">x</p><h1 data-id="b">y</h1>');
    editor.unmount();
  });
});

describe("plugins", () => {
  test("are made once the schema is known, in priority order", () => {
    const made: string[] = [];
    const editor = createEditor({
      extension: union(
        basics(),
        definePlugin(({ schema }) => (made.push(Object.keys(schema.marks).join()), [])),
      ),
    });
    expect(made).toEqual(["bold"]);
    expect(editor.plugins.length).toBeGreaterThan(0);
  });
});

test("defineNodes and defineMarks carry their names into the types", () => {
  const e = union(defineNodes({ doc: { content: "block+" }, quote: { content: "text*", group: "block" } }), defineMarks({ bold: {} }));
  expectTypeOf<TypingOf<typeof e>["nodes"]>().toEqualTypeOf<"doc" | "quote">();
  expectTypeOf<TypingOf<typeof e>["marks"]>().toEqualTypeOf<"bold">();
});

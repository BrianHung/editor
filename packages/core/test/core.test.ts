import { InputRule, undoInputRule } from "prosemirror-inputrules";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { describe, expect, expectTypeOf, test } from "vitest";
import {
  Priority,
  type TypingOf,
  type Content,
  type Extension,
  createState,
  defineInputRule,
  defineKeymap,
  defineMarks,
  defineNodeAttr,
  defineNodes,
  definePlugin,
  flatten,
  isMarkActive,
  resolve,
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
const bold = () => union(defineMarks({ bold: { parseDOM: [{ tag: "strong" }], toDOM: () => ["strong", 0] } }), defineKeymap({ "Mod-b": toggleMark("bold") }));
const basics = () => union(doc(), text(), paragraph(), heading(), bold());

/** A plain ProseMirror view of the extension's state. */
const mount = (extension: Extension, content?: Content) => new EditorView(document.createElement("div"), { state: createState(extension, { content }) });

/** Type into a view as a person would, through its input handlers. */
function type(view: EditorView, chars: string) {
  for (const ch of chars) {
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)));
    if (!handled) view.dispatch(view.state.tr.insertText(ch, from, to));
  }
}

describe("createState", () => {
  test("assembles the schema from the node and mark extensions present", () => {
    const state = createState(basics());
    expect(Object.keys(state.schema.nodes)).toEqual(["doc", "text", "paragraph", "heading"]);
    expect(Object.keys(state.schema.marks)).toEqual(["bold"]);
    expect(state.schema.topNodeType.name).toBe("doc");
    // The first block is the default one: a new document is a paragraph.
    expect(state.doc.toString()).toBe("doc(paragraph)");
  });

  test("a higher-priority node comes first in its group, so it is the default block", () => {
    expect(createState(union(doc(), text(), paragraph(), withPriority(heading(), Priority.high))).doc.toString()).toBe("doc(heading)");
  });

  test("the first definition of a name wins, so an app can replace an extension's node", () => {
    const mine = defineNodes({ paragraph: { content: "inline*", group: "block", toDOM: () => ["div", { class: "mine" }, 0] } });
    const { schema } = resolve(union(withPriority(mine, Priority.high), basics()));
    expect(schema.nodes.paragraph!.spec.toDOM!(schema.nodes.paragraph!.create())).toEqual(["div", { class: "mine" }, 0]);
  });

  test("without a doc or text node it says which extension is missing", () => {
    expect(() => resolve(union(text(), paragraph()))).toThrow(/defineDoc/);
    expect(() => resolve(union(doc(), paragraph()))).toThrow(/defineText/);
  });

  test("starts from HTML, JSON or a node, with the cursor where asked", () => {
    const state = createState(basics(), { content: "<h2>Plan</h2><p>a <strong>bold</strong> step</p>", selection: "end" });
    expect(state.doc.toString()).toBe('doc(heading("Plan"), paragraph("a ", bold("bold"), " step"))');
    expect(state.selection.from).toBe(state.doc.content.size - 1);
    const again = createState(basics(), { content: state.doc.toJSON() });
    // Another state has its own schema, so compare the content, not the nodes.
    expect(again.doc.toJSON()).toEqual(state.doc.toJSON());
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
    const view = mount(
      union(
        basics(),
        defineKeymap({ Enter: () => (seen.push("low"), true) }),
        withPriority(defineKeymap({ Enter: () => (seen.push("high"), true) }), Priority.high),
      ),
    );
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Enter" })));
    expect(seen).toEqual(["high"]);
    view.destroy();
  });
});

describe("commands", () => {
  test("are ProseMirror commands: run them on a view's state and dispatch", () => {
    const view = mount(basics(), "<p>hello</p>");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
    expect(toggleMark("bold")(view.state)).toBe(true); // can it? (no dispatch)
    expect(isMarkActive(view, "bold")).toBe(false);
    expect(toggleMark("bold")(view.state, view.dispatch)).toBe(true);
    expect(isMarkActive(view, "bold")).toBe(true);
    expect(setBlockType("heading", { level: 2 })(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.toString()).toBe('doc(heading(bold("hello")))');
    view.destroy();
  });

  test("a command for a type the schema doesn't have doesn't apply", () => {
    expect(toggleMark("italic")(createState(basics()))).toBe(false);
  });
});

describe("input rules", () => {
  test("every extension's rules share one plugin, so undoInputRule takes any back", () => {
    const view = mount(
      union(
        basics(),
        defineInputRule(
          ({ schema }) => new InputRule(/^#\s$/, (state, _m, start, end) => state.tr.delete(start, end).setBlockType(start, start, schema.nodes.heading!)),
        ),
        defineInputRule(new InputRule(/->$/, "→")),
      ),
    );
    expect(view.state.plugins.filter((p) => (p.spec as { isInputRules?: boolean }).isInputRules)).toHaveLength(1);
    type(view, "# ");
    expect(view.state.doc.toString()).toBe("doc(heading)");
    expect(undoInputRule(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.toString()).toBe('doc(paragraph("# "))');
    type(view, "a->");
    expect(view.state.doc.textContent).toBe("# a→");
    view.destroy();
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
    const view = mount(union(basics(), align, id), '<p style="text-align: center" data-id="a">x</p><h1 data-id="b">y</h1>');
    const [p, h] = [view.state.doc.child(0), view.state.doc.child(1)];
    expect(p.attrs).toEqual({ align: "center", id: "a" });
    expect(h.attrs).toEqual({ level: 1, id: "b" });
    expect(view.dom.innerHTML).toBe('<p style="text-align: center;" data-id="a">x</p><h1 data-id="b">y</h1>');
    view.destroy();
  });
});

describe("plugins", () => {
  test("are made once the schema is known, in priority order", () => {
    const made: string[] = [];
    const { plugins } = resolve(
      union(
        basics(),
        definePlugin(({ schema }) => (made.push(Object.keys(schema.marks).join()), [])),
      ),
    );
    expect(made).toEqual(["bold"]);
    expect(plugins.length).toBeGreaterThan(0);
  });
});

test("defineNodes and defineMarks carry their names into the types", () => {
  const e = union(defineNodes({ doc: { content: "block+" }, quote: { content: "text*", group: "block" } }), defineMarks({ bold: {} }));
  expectTypeOf<TypingOf<typeof e>["nodes"]>().toEqualTypeOf<"doc" | "quote">();
  expectTypeOf<TypingOf<typeof e>["marks"]>().toEqualTypeOf<"bold">();
});

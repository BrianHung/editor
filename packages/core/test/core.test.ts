import { InputRule, undoInputRule } from "prosemirror-inputrules";
import { type Command, EditorState, Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import {
  Priority,
  type Content,
  type Extension,
  captionedBlockAt,
  captionedBlockKeys,
  changedRanges,
  createState,
  isRemoteTransaction,
  defineInputRule,
  defineKeymap,
  defineMarks,
  defineNodeAttr,
  defineNodeView,
  defineNodes,
  definePlugin,
  getText,
  isMarkActive,
  resolve,
  setBlockType,
  toggleMark,
  union,
  withPriority,
} from "../src";
import { flatten } from "../src/resolve";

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
    const order = (e: Parameters<typeof flatten>[0]) => flatten(e).map((f) => Object.keys(f.value as object)[0]);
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

test("changedRanges: what a group of transactions wrote, in the last one's document", () => {
  const state = createState(basics(), { content: "<p>hello</p><p>world</p>" });
  const first = state.tr.insertText("XY", 8); // in "world"
  const second = state.apply(first).tr.insertText("Z", 1); // before it, which moves it on by one
  expect(changedRanges([first, second])).toEqual([
    { from: 9, to: 11 },
    { from: 1, to: 2 },
  ]);
});

test("isRemoteTransaction: what each collaboration binding marks its own with, and not a local edit kept out of history", () => {
  const tr = () => createState(basics()).tr.insertText("x", 1);
  // y-prosemirror and prosemirror-collab mark theirs with these plugin keys.
  expect(isRemoteTransaction(tr().setMeta(new PluginKey("y-sync"), { isChangeOrigin: true }))).toBe(true);
  expect(isRemoteTransaction(tr().setMeta(new PluginKey("collab"), { version: 1 }).setMeta("addToHistory", false))).toBe(true);
  expect(isRemoteTransaction(tr().setMeta("remote", true))).toBe(true);
  expect(isRemoteTransaction(tr().setMeta("addToHistory", false))).toBe(false);
  expect(isRemoteTransaction(tr())).toBe(false);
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

  test("one with a key that two extensions bring is in the state once", () => {
    const key = new PluginKey("shared");
    const shared = () => definePlugin(new Plugin({ key }));
    const { plugins } = resolve(union(basics(), shared(), shared(), definePlugin(new Plugin({ key: new PluginKey("shared") }))));
    expect(plugins.filter((p) => p.spec.key === key)).toHaveLength(1);
    expect(plugins.filter((p) => p.spec.key)).toHaveLength(2);
  });
});

describe("resolving again", () => {
  const rule = () => defineInputRule(new InputRule(/->$/, "→"));

  test("hands back the same plugins for the same schema, the input rules' and node views' included", () => {
    const ext = union(
      basics(),
      rule(),
      defineNodeView("heading", () => ({ dom: document.createElement("h1") })),
    );
    const first = resolve(ext);
    expect(resolve(ext, first.schema).plugins).toEqual(first.plugins);
    expect(resolve(ext, first.schema).plugins.every((p, i) => p === first.plugins[i])).toBe(true);
  });

  test("of two plugins with one key, the first is kept, so a later extension can override an earlier one's options", () => {
    const key = new PluginKey("one");
    const a = new Plugin({ key });
    const b = new Plugin({ key });
    const { plugins } = resolve(union(basics(), definePlugin(a), definePlugin(b)));
    expect(plugins).toContain(a);
    expect(plugins).not.toContain(b);
    expect(() => EditorState.create({ schema: resolve(basics()).schema, plugins })).not.toThrow();
  });

  test("against a running editor's schema, a node or mark it lacks is refused, not left out", () => {
    const { schema } = resolve(basics());
    expect(() => resolve(union(basics(), defineMarks({ italic: {} })), schema)).toThrow(/"italic" isn't in this editor's schema/);
    expect(() => resolve(union(basics(), defineKeymap({ F2: () => true })), schema)).not.toThrow();
  });
});

test("content from another schema is carried over through its JSON", () => {
  const theirs = createState(basics(), { content: "<p>hi</p>" }).doc;
  const mine = createState(basics(), { content: theirs });
  expect(mine.doc.type.schema).not.toBe(theirs.type.schema);
  expect(mine.doc.toJSON()).toEqual(theirs.toJSON());
});

test("getText reads a leaf as its leafText, a line break as a newline, and any other leaf as nothing", () => {
  const { schema } = resolve(
    defineNodes({
      doc: { content: "paragraph+" },
      paragraph: { content: "inline*", group: "block" },
      text: { group: "inline" },
      br: { inline: true, group: "inline", linebreakReplacement: true },
      mention: { inline: true, group: "inline", atom: true, attrs: { label: {} }, leafText: (node) => `@${node.attrs.label}` },
      image: { inline: true, group: "inline" },
    }),
  );
  const { br, mention, image, paragraph } = schema.nodes;
  const doc = schema.node("doc", null, [
    paragraph!.create(null, [schema.text("hi "), mention!.create({ label: "Grace" }), br!.create(), schema.text("ok"), image!.create()]),
    paragraph!.create(null, schema.text("next")),
  ]);
  expect(getText(doc)).toBe("hi @Grace\nok\n\nnext");
});

describe("captioned blocks", () => {
  const isFigure = (node: { type: { name: string } }) => node.type.name === "figure";
  const figure = () =>
    defineNodes({
      figure: {
        content: "inline*",
        group: "block",
        isolating: true,
        selectable: true,
        parseDOM: [{ tag: "figure" }],
        toDOM: () => ["figure", 0],
      },
    });
  const keys = captionedBlockKeys(isFigure);
  const at = (content: string, pos: number) => {
    const state = createState(union(basics(), figure()), { content });
    return state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)));
  };
  const applied = (state: EditorState, command: Command) => {
    let next = state;
    command(state, (tr) => {
      next = state.apply(tr);
    });
    return next;
  };

  test("the arrows select the block from the line beside it, then go into its caption", () => {
    const selected = applied(at("<p>ab</p><figure>cap</figure>", 3), keys.ArrowDown);
    expect(captionedBlockAt(selected, isFigure)).toMatchObject({ pos: 4, inCaption: false });
    expect(captionedBlockAt(applied(selected, keys.ArrowDown), isFigure)).toMatchObject({ pos: 4, inCaption: true });
  });

  test("past the page's first or last block the arrows are left to the next handler, such as the gap cursor's", () => {
    const last = applied(at("<p>ab</p><figure></figure>", 3), keys.ArrowDown);
    expect(captionedBlockAt(last, isFigure)).toMatchObject({ pos: 4, inCaption: false });
    expect(keys.ArrowDown(last)).toBe(false);
    const first = applied(at("<figure>cap</figure><p>ab</p>", 6), keys.ArrowUp);
    expect(captionedBlockAt(first, isFigure)).toMatchObject({ pos: 0, inCaption: false });
    expect(keys.ArrowUp(first)).toBe(false);
  });

  test("Enter in a caption starts a line below, taking the words after the cursor", () => {
    const state = applied(at("<figure>capt</figure>", 4), keys.Enter);
    expect(state.doc.toString()).toBe('doc(figure("cap"), paragraph("t"))');
  });

  test("Backspace on an empty line after a block selects the block and removes the line", () => {
    const state = applied(at("<figure>cap</figure><p></p>", 6), keys.Backspace);
    expect(state.doc.toString()).toBe('doc(figure("cap"))');
    expect(captionedBlockAt(state, isFigure)).toMatchObject({ pos: 0, inCaption: false });
  });
});

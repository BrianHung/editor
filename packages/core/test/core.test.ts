import { Fragment } from "prosemirror-model";
import { InputRule, undoInputRule } from "prosemirror-inputrules";
import { history, undo } from "prosemirror-history";
import { type Command, EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { tagged } from "@editor-components/test-utils";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import {
  addEffects,
  changedMapping,
  changedRanges,
  type Content,
  createState,
  defineEffect,
  defineInputRule,
  defineKeymap,
  defineMarks,
  defineNodeAttr,
  defineNodes,
  defineNodeViews,
  definePlugin,
  deleteBackward,
  effectOf,
  effectValues,
  type Extension,
  facets,
  facetValue,
  filterDispatch,
  getText,
  isActive,
  isRemoteTransaction,
  Priority,
  randomId,
  remoteEffect,
  remoteTransactions,
  resolveExtension,
  sequence,
  setBlockType,
  textSlice,
  toggleMark,
  union,
  withPriority,
} from "../src";
import { mapEffects } from "../src/effect";
import { rebaseTransaction } from "../src/binding";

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

/** prosemirror-test-builder's builders for `basics()`: `b.doc(b.p("he<a>llo"))`, its tags read back from `.tag`. */
const b = tagged(basics());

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
    const { schema } = resolveExtension(union(withPriority(mine, Priority.high), basics()));
    expect(schema.nodes.paragraph!.spec.toDOM!(schema.nodes.paragraph!.create())).toEqual(["div", { class: "mine" }, 0]);
  });

  test("without a doc or text node it says which extension is missing", () => {
    expect(() => resolveExtension(union(text(), paragraph()))).toThrow(/defineDoc/);
    expect(() => resolveExtension(union(doc(), paragraph()))).toThrow(/defineText/);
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

  test("a node's view and its component are one rank: the higher draws it", () => {
    const view = defineNodeViews({ heading: () => ({ dom: document.createElement("h1") }) });
    const component = facets.nodeComponents.of({ name: "heading", component: "heading component" });
    const drawn = (ext: Extension) => {
      const { plugins, components } = resolveExtension(union(basics(), ext));
      const views = plugins.flatMap((p) => Object.keys(p.props.nodeViews ?? {}));
      return { views, components: Object.keys(components.nodes) };
    };
    expect(drawn(union(view, component))).toEqual({ views: ["heading"], components: [] });
    expect(drawn(union(component, view))).toEqual({ views: [], components: ["heading"] });
    expect(drawn(union(component, withPriority(view, Priority.high)))).toEqual({ views: ["heading"], components: [] });
    expect(drawn(union(view, withPriority(component, Priority.high)))).toEqual({ views: [], components: ["heading"] });
  });
});

describe("commands", () => {
  test("are ProseMirror commands: run them on a view's state and dispatch", () => {
    const start = b.doc(b.p("<a>hello<b>"));
    const view = mount(basics(), start);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, start.tag.a ?? 0, start.tag.b)));
    expect(toggleMark("bold")(view.state)).toBe(true); // can it? (no dispatch)
    expect(isActive(view, "bold")).toBe(false);
    expect(toggleMark("bold")(view.state, view.dispatch)).toBe(true);
    expect(isActive(view, "bold")).toBe(true);
    expect(setBlockType("heading", { level: 2 })(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.toString()).toBe('doc(heading(bold("hello")))');
    view.destroy();
  });

  test("a command for a type the schema doesn't have doesn't apply", () => {
    expect(toggleMark("italic")(createState(basics()))).toBe(false);
  });
});

test("changedRanges: what a group of transactions wrote, in the last one's document", () => {
  const start = b.doc(b.p("<b>hello"), b.p("<a>world"));
  const { a = 0, b: before = 0 } = start.tag;
  const state = createState(basics(), { content: start });
  const first = state.tr.insertText("XY", a);
  const second = state.apply(first).tr.insertText("Z", before); // before it, which moves it on by one
  expect(changedRanges([first, second])).toEqual([
    { from: 9, to: 11 },
    { from: 1, to: 2 },
  ]);
});

test("changedRanges: a mark added to or taken from text writes that text, though it moves nothing", () => {
  const start = b.doc(b.p("hello"), b.p("<a>wor<b>ld"));
  const { a = 0, b: end = 0 } = start.tag;
  const state = createState(basics(), { content: start });
  const bold = state.schema.marks.bold!.create();
  const added = state.tr.addMark(a, end, bold);
  expect(changedRanges([added])).toEqual([{ from: 8, to: 11 }]);
  expect(changedRanges([state.apply(added).tr.removeMark(9, 10, bold)])).toEqual([{ from: 9, to: 10 }]);
});

test("changedRanges: a step with an empty map that changes content, such as undoing a mark put over another of its type, writes where it changed", () => {
  const link = defineMarks({
    link: {
      attrs: { href: {} },
      inclusive: false,
      toDOM: (m) => ["a", { href: m.attrs.href }, 0],
      parseDOM: [{ tag: "a[href]", getAttrs: (d) => ({ href: d.getAttribute("href") }) }],
    },
  });
  const state = createState(union(basics(), link), { content: '<p>one</p><p><a href="a">ab</a>c</p>' });
  const over = state.tr.addMark(6, 9, state.schema.marks.link!.create({ href: "b" }));
  const after = state.apply(over);
  // prosemirror-transform inverts it into a step of several mark steps, a class it doesn't export.
  const inverse = over.steps[0]!.invert(state.doc);
  expect(inverse.constructor.name).toBe("MarkSetStep");
  const undone = after.tr.step(inverse);
  expect(undone.doc.eq(state.doc)).toBe(true);
  expect(changedRanges([undone])).toEqual([{ from: 6, to: 9 }]);
});

test("changedRanges and changedMapping: a step that replaces the whole document, as y-prosemirror's do, counts only where it differs", () => {
  const state = createState(basics(), { content: "<p>one</p><p>two</p><p>three</p>" });
  const local = state.tr.insertText("!", 4); // "one!", before the rewrite
  const after = state.apply(local);
  // Another peer's "X" at the start of "three", the rest of the document the same nodes.
  const { doc } = after;
  const three = doc.child(2);
  const rewrite = after.tr.replaceWith(0, doc.content.size, doc.content.replaceChild(2, three.copy(three.content.addToStart(after.schema.text("X")))));
  expect(changedRanges([rewrite])).toEqual([{ from: 12, to: 13 }]);
  // An earlier transaction's range moves through it as through the change alone, not to the document's ends.
  expect(changedRanges([local, rewrite])).toEqual([
    { from: 4, to: 5 },
    { from: 12, to: 13 },
  ]);
  const mapping = changedMapping(rewrite);
  expect([mapping.map(2), mapping.map(12, -1), mapping.map(14)]).toEqual([2, 12, 15]);
  expect(rewrite.mapping.map(2, -1)).toBe(0);
  // A rewrite that changes nothing changes no range.
  expect(changedRanges([after.tr.replaceWith(0, doc.content.size, doc.content)])).toEqual([]);
  // Typing a letter that repeats the one beside it ("oo" in "two") is one letter, wherever the diff finds it.
  const two = doc.child(1);
  const repeat = after.tr.replaceWith(0, doc.content.size, doc.content.replaceChild(1, two.copy(two.content.append(Fragment.from(after.schema.text("o"))))));
  const [range] = changedRanges([repeat]);
  expect(range && range.to - range.from).toBe(1);
});

test("changedMapping: two changes far apart in one whole-document replace are two ranges, and what lies between them stays", () => {
  const state = createState(basics(), { content: "<p>one</p><p>two</p><p>three</p><p>four</p>" });
  const { doc, schema } = state;
  const edit = (node: (typeof doc)["firstChild"] & {}, text: string) => node.copy(node.content.addToStart(schema.text(text)));
  // Another peer typed at the start of "one" and of "four", sent as one replace with the nodes it
  // didn't change kept, as y-prosemirror sends a batch.
  const content = doc.content.replaceChild(0, edit(doc.child(0), "A")).replaceChild(3, edit(doc.child(3), "BB"));
  const rewrite = state.tr.replaceWith(0, doc.content.size, content);
  expect(changedRanges([rewrite])).toEqual([
    { from: 1, to: 2 },
    { from: 19, to: 21 },
  ]);
  const mapping = changedMapping(rewrite);
  // "two" and "three" move by the one letter before them, and stay whole.
  expect([mapping.map(6), mapping.map(9), mapping.map(11), mapping.map(16)]).toEqual([7, 10, 12, 17]);
  expect(mapping.mapResult(6).deleted || mapping.mapResult(16).deleted).toBe(false);
  // After both, by all three letters.
  expect(mapping.map(doc.content.size)).toBe(doc.content.size + 3);
  // Inside a block both changed nodes share, by its content: a nested change is narrowed too.
  const blockquote = defineNodes({ blockquote: { content: "block+", group: "block", parseDOM: [{ tag: "blockquote" }], toDOM: () => ["blockquote", 0] } });
  const nested = createState(union(basics(), blockquote), { content: "<blockquote><p>one</p><p>two</p></blockquote><p>three</p>" });
  const quote = nested.doc.child(0);
  const inner = quote.copy(quote.content.replaceChild(1, edit(quote.child(1), "X")));
  const deep = nested.tr.replaceWith(0, nested.doc.content.size, nested.doc.content.replaceChild(0, inner));
  expect(changedRanges([deep])).toEqual([{ from: 7, to: 8 }]);
});

test("an effect with a map moves through the steps after it; one whose place is gone is dropped, one without a map is carried", () => {
  const state = createState(basics(), { content: "<p>hello world</p>" });
  const at = defineEffect<number>({ map: (pos, mapping) => (mapping.mapResult(pos).deleted ? undefined : mapping.map(pos)) });
  const plain = defineEffect<number>();
  const tr = state.tr.insertText("Oh, ", 1);
  expect(mapEffects([at.of(7), plain.of(7)], tr.mapping).map((effect) => effect.value)).toEqual([11, 7]);
  expect(mapEffects([at.of(3)], state.tr.delete(1, 6).mapping)).toEqual([]);
  // A sequence moves the effects of each command through the steps of the ones after it.
  const mark: Command = (s, dispatch) => (dispatch?.(addEffects(s.tr, at.of(7))), true);
  const type: Command = (s, dispatch) => (dispatch?.(s.tr.insertText("Oh, ", 1)), true);
  let sent: Transaction | undefined;
  sequence(mark, type)(state, (t) => (sent = t));
  expect(sent && effectValues(sent, at)).toEqual([11]);
});

test("rebaseTransaction: steps and effects over what was applied since; its meta kept, a plugin's own refused", () => {
  const extension = union(
    basics(),
    definePlugin(() => history()),
  );
  const state = createState(extension, { content: "<p>hello world</p>" });
  const at = defineEffect<number>({ map: (pos, mapping) => mapping.map(pos) });
  const typed = state.tr.insertText("Oh, ", 1);
  const { state: now, transactions } = state.applyTransaction(typed);
  const stale = addEffects(state.tr.insertText("big ", 7), at.of(11)).setMeta("addToHistory", false).setMeta("mine", true);
  const rebased = rebaseTransaction(stale, transactions, now);
  expect(rebased && now.apply(rebased).doc.textContent).toBe("Oh, hello big world");
  expect(rebased && [effectValues(rebased, at), rebased.getMeta("addToHistory"), rebased.getMeta("mine")]).toEqual([[15], false, true]);
  // Not reached by what was applied since.
  expect(rebaseTransaction(stale, [], now)).toBeNull();
  // An undo carries the history it leaves, for the older document: it can't be moved.
  let undone: Transaction | undefined;
  undo(now, (t) => (undone = t));
  const later = now.applyTransaction(now.tr.insertText("!", 1));
  expect(undone && rebaseTransaction(undone, later.transactions, later.state)).toBeNull();
});

test("isRemoteTransaction: the remote effect, a binding's own mark through remoteTransactions, and not a local edit kept out of history", () => {
  const sync = new PluginKey("sync");
  const state = createState(
    union(
      basics(),
      remoteTransactions.of((tr) => tr.getMeta(sync)?.origin === "peer"),
    ),
  );
  const tr = () => state.tr.insertText("x", 1);
  expect(isRemoteTransaction(addEffects(tr(), remoteEffect.of(true)), state)).toBe(true);
  expect(isRemoteTransaction(tr().setMeta(sync, { origin: "peer" }), state)).toBe(true);
  expect(isRemoteTransaction(tr().setMeta(sync, { origin: "here" }), state)).toBe(false);
  // Only the binding's own key: another plugin of the same name is not it.
  expect(isRemoteTransaction(tr().setMeta(new PluginKey("sync"), { origin: "peer" }), state)).toBe(false);
  expect(isRemoteTransaction(tr().setMeta("addToHistory", false), state)).toBe(false);
  expect(isRemoteTransaction(tr(), state)).toBe(false);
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

  test("Backspace takes back the rule that just fired, bound once however many extensions add rules", () => {
    const view = mount(union(basics(), defineInputRule(new InputRule(/->$/, "→")), defineInputRule(new InputRule(/<-$/, "←"))));
    expect(facetValue(view.state, deleteBackward.handlers).filter((handler) => handler === undoInputRule)).toHaveLength(1);
    type(view, "a<-");
    expect(deleteBackward(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.textContent).toBe("a<-");
    // Typed past, the rule is no longer the last thing done: Backspace is left to the browser.
    type(view, "->b");
    expect(deleteBackward(view.state, view.dispatch)).toBe(false);
    expect(view.state.doc.textContent).toBe("a<-→b");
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

describe("resolving again", () => {
  const rule = () => defineInputRule(new InputRule(/->$/, "→"));

  test("hands back a state's plugins, the input rules' and node views' included, and makes another editor its own", () => {
    const plugins: Plugin[] = [];
    const made = definePlugin(() => plugins[plugins.push(new Plugin({})) - 1] ?? []);
    const ext = union(basics(), made, rule(), defineNodeViews({ heading: () => ({ dom: document.createElement("h1") }) }));
    const state = createState(ext);
    const again = resolveExtension(ext, { schema: state.schema, state }).plugins;
    expect(again.every((p, i) => p === state.plugins[i])).toBe(true);
    const other = createState(ext, { schema: state.schema });
    expect(plugins).toHaveLength(2);
    expect(state.plugins).toContain(plugins[0]);
    expect(other.plugins).toContain(plugins[1]);
  });

  test("of plugins with one key, the first is kept, so a later extension can override an earlier one's options", () => {
    const key = new PluginKey("one");
    const a = new Plugin({ key });
    const b = new Plugin({ key });
    const { plugins } = resolveExtension(union(basics(), definePlugin(a), definePlugin(b), definePlugin(new Plugin({ key: new PluginKey("one") }))));
    expect(plugins).toContain(a);
    expect(plugins).not.toContain(b);
    // A key made apart is another key, however it is named. The others are the transaction log's
    // and the configuration's own.
    expect(plugins.filter((p) => p.spec.key)).toHaveLength(4);
    expect(() => EditorState.create({ schema: resolveExtension(basics()).schema, plugins })).not.toThrow();
  });

  test("against a running editor's schema, a node or mark it lacks is refused, not left out", () => {
    const { schema } = resolveExtension(basics());
    expect(() => resolveExtension(union(basics(), defineMarks({ italic: {} })), { schema: schema })).toThrow(/"italic" isn't in this editor's schema/);
    expect(() => resolveExtension(union(basics(), defineKeymap({ F2: () => true })), { schema: schema })).not.toThrow();
  });
});

test("content from another schema is carried over through its JSON", () => {
  const theirs = createState(basics(), { content: "<p>hi</p>" }).doc;
  const mine = createState(basics(), { content: theirs });
  expect(mine.doc.type.schema).not.toBe(theirs.type.schema);
  expect(mine.doc.toJSON()).toEqual(theirs.toJSON());
});

test("getText reads a leaf as its leafText, a line break as a newline, and any other leaf as nothing", () => {
  const { schema } = resolveExtension(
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

test("textSlice makes a paragraph a line, blank lines kept, open to join the text around it", () => {
  const { schema } = resolveExtension(
    defineNodes({ doc: { content: "paragraph+" }, paragraph: { content: "inline*", group: "block" }, text: { group: "inline" } }),
  );
  const slice = textSlice(schema, "one\r\n\r\n  two\nthree");
  expect(slice.content.toString()).toBe('<paragraph("one"), paragraph, paragraph("  two"), paragraph("three")>');
  expect([slice.openStart, slice.openEnd]).toEqual([1, 1]);
});

test("effects: typed values a transaction carries, read back by their kind, in order", () => {
  const open = defineEffect<number>({ set: true });
  const close = defineEffect<null>({ set: true });
  const state = createState(basics());
  const tr = addEffects(state.tr, open.of(1), close.of(null));
  addEffects(tr, open.of(2));
  expect(effectValues(tr, open)).toEqual([1, 2]);
  expect(effectOf(tr, open)).toBe(2);
  expect(effectOf(tr, close)).toBeNull();
  expect(effectValues(tr, close).length > 0).toBe(true);
  expect(effectValues(state.tr, close).length > 0).toBe(false);
  // Only a kind that sets one value is read last-wins; one that adds is read in order.
  const add = defineEffect<number>();
  // @ts-expect-error: `effectOf` takes only a kind declared `set`.
  effectOf(tr, add);
  expect(effectValues(state.tr, open)).toEqual([]);
});

test("a dispatch filter replaces a transaction, or drops it by returning null, and the filters after never see a dropped one", () => {
  const later: string[] = [];
  const state = createState(
    union(
      basics(),
      withPriority(
        facets.dispatchFilters.of((tr) => (tr.getMeta("drop") ? null : tr)),
        Priority.high,
      ),
      facets.dispatchFilters.of((tr) => {
        later.push(tr.getMeta("name"));
        return tr.setMeta("seen", true);
      }),
    ),
    { content: "<p>hi</p>" },
  );
  expect(filterDispatch(state, state.tr.setMeta("drop", true).setMeta("name", "dropped"))).toBeNull();
  expect(filterDispatch(state, state.tr.setMeta("name", "kept"))?.getMeta("seen")).toBe(true);
  expect(later).toEqual(["kept"]);
});

test("randomId: 12 hex characters, from getRandomValues, a new one each time", () => {
  const ids = new Set(Array.from({ length: 100 }, randomId));
  expect(ids.size).toBe(100);
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{12}$/);
});

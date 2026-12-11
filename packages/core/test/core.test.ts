import { Fragment, Slice } from "prosemirror-model";
import { InputRule, undoInputRule } from "prosemirror-inputrules";
import { history, undo } from "prosemirror-history";
import { type Command, EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { tagged } from "@editor-components/test-utils";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import {
  Priority,
  type Content,
  addEffects,
  formatFileSize,
  defineEffect,
  effectOf,
  effectsOf,
  hasEffect,
  type Extension,
  changedMapping,
  changedRanges,
  createState,
  isRemoteTransaction,
  isSafeURL,
  remote,
  remoteTransactions,
  blockTypes,
  blockTypesOf,
  facets,
  filterDispatch,
  defineFileDropHandler,
  defineFilePasteHandler,
  defineInputRule,
  deleteBackward,
  facetValue,
  defineKeymap,
  defineMarks,
  defineNodeAttr,
  defineNodeViews,
  defineNodes,
  definePlugin,
  getText,
  isActive,
  mapEffects,
  resolve,
  sequence,
  setBlockType,
  toggleMark,
  union,
  withPriority,
} from "../src";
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
  expect(sent && effectsOf(sent, at)).toEqual([11]);
});

test("rebaseTransaction: steps and effects over what was applied since; ProseMirror's meta kept, a plugin's own refused", () => {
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
  expect(rebased && [effectsOf(rebased, at), rebased.getMeta("addToHistory"), rebased.getMeta("mine")]).toEqual([[15], false, undefined]);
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
  expect(isRemoteTransaction(addEffects(tr(), remote.of(true)), state)).toBe(true);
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

  test("hands back the same plugins for the same schema, the input rules' and node views' included", () => {
    const ext = union(basics(), rule(), defineNodeViews({ heading: () => ({ dom: document.createElement("h1") }) }));
    const first = resolve(ext);
    expect(resolve(ext, first.schema).plugins).toEqual(first.plugins);
    expect(resolve(ext, first.schema).plugins.every((p, i) => p === first.plugins[i])).toBe(true);
  });

  test("of plugins with one key, the first is kept, so a later extension can override an earlier one's options", () => {
    const key = new PluginKey("one");
    const a = new Plugin({ key });
    const b = new Plugin({ key });
    const { plugins } = resolve(union(basics(), definePlugin(a), definePlugin(b), definePlugin(new Plugin({ key: new PluginKey("one") }))));
    expect(plugins).toContain(a);
    expect(plugins).not.toContain(b);
    // A key made apart is another key, however it is named. The third is the transaction log's.
    expect(plugins.filter((p) => p.spec.key)).toHaveLength(3);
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

test("isSafeURL reads the scheme as a browser does, and lets through only the schemes, data types and relative URLs asked for", () => {
  for (const bad of ["javascript:alert(1)", "java\tscript:alert(1)", " \u0001javascript:alert(1)", "JAVASCRIPT:x", "data:text/html,x", "vbscript:x", ""])
    expect(isSafeURL(bad)).toBe(false);
  for (const good of ["/docs", "#top", "a.png", "https://a.com", "mailto:a@b.co", "tel:123"]) expect(isSafeURL(good)).toBe(true);
  const picture = { schemes: ["http", "https", "blob"], data: ["image/"] };
  expect(isSafeURL("data:image/png;base64,AA", picture)).toBe(true);
  expect(isSafeURL("data:text/html,x", picture)).toBe(false);
  expect(isSafeURL("mailto:a@b.co", picture)).toBe(false);
  expect(isSafeURL("blob:https://a.com/1", picture)).toBe(true);
  expect(isSafeURL("data:application/pdf,x", { data: (type) => type === "application/pdf" })).toBe(true);
  expect(isSafeURL("/frame", { schemes: ["https"], relative: false })).toBe(false);
});

test("effects: typed values a transaction carries, read back by their kind, in order", () => {
  const open = defineEffect<number>();
  const close = defineEffect<null>();
  const state = createState(basics());
  const tr = addEffects(state.tr, open.of(1), close.of(null));
  addEffects(tr, open.of(2));
  expect(effectsOf(tr, open)).toEqual([1, 2]);
  expect(effectOf(tr, open)).toBe(2);
  expect(effectOf(tr, close)).toBeNull();
  expect(hasEffect(tr, close)).toBe(true);
  expect(hasEffect(state.tr, close)).toBe(false);
  expect(effectsOf(state.tr, open)).toEqual([]);
});

describe("file handlers", () => {
  const pdf = new File(["%PDF"], "a.pdf", { type: "application/pdf" });
  const paste = (view: EditorView, files: File[]) =>
    view.someProp("handlePaste", (f) => f(view, { clipboardData: { files, getData: () => "" } } as unknown as ClipboardEvent, Slice.empty));

  test("files pasted go to the handlers, highest priority first, until one takes them", () => {
    const seen: string[] = [];
    const view = mount(
      union(
        basics(),
        defineFilePasteHandler(({ files }) => (seen.push(`default ${files[0]!.name}`), true)),
        withPriority(
          defineFilePasteHandler(() => (seen.push("high"), false)),
          Priority.high,
        ),
      ),
      "<p>hi</p>",
    );
    expect(paste(view, [pdf])).toBe(true);
    expect(seen).toEqual(["high", "default a.pdf"]);
    // A paste with no files never reaches them.
    expect(paste(view, [])).toBeFalsy();
    expect(seen).toHaveLength(2);
    view.destroy();
  });

  test("files dropped from outside go to the drop handlers, with where they fell; a move inside the editor doesn't", () => {
    const seen: number[] = [];
    const view = mount(
      union(
        basics(),
        defineFileDropHandler(({ pos }) => (seen.push(pos), true)),
      ),
      "<p>hi</p>",
    );
    view.posAtCoords = () => ({ pos: 2, inside: -1, affinity: 0 });
    let prevented = false;
    const drop = (moved: boolean) =>
      view.someProp("handleDrop", (f) =>
        f(
          view,
          { dataTransfer: { files: [pdf] }, clientX: 0, clientY: 0, preventDefault: () => (prevented = true) } as unknown as DragEvent,
          Slice.empty,
          moved,
        ),
      );
    expect(drop(true)).toBeFalsy();
    expect(drop(false)).toBe(true);
    expect(seen).toEqual([2]);
    expect(prevented).toBe(true);
    view.destroy();
  });
});

test("formatFileSize gives a size as people read it", () => {
  expect([0, 8, 1024, 2560, 25_088, 3 * 1024 ** 2, 1.5 * 1024 ** 3].map(formatFileSize)).toEqual(["0 B", "8 B", "1 KB", "2.5 KB", "25 KB", "3 MB", "1.5 GB"]);
  expect(formatFileSize(null)).toBe("");
  expect(formatFileSize(-1)).toBe("");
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

describe("blockTypesOf", () => {
  test("reports Text for a schema with a paragraph that no extension gave a block type, first, and the same list each time", () => {
    const state = createState(union(basics(), blockTypes.of({ id: "heading-1", title: "Heading 1", group: "text", node: "heading", attrs: { level: 1 } })));
    const types = blockTypesOf(state);
    expect(types.map((type) => [type.id, type.node, type.attrs])).toEqual([
      ["text", "paragraph", undefined],
      ["heading-1", "heading", { level: 1 }],
    ]);
    expect(blockTypesOf(state)).toBe(types);
    const text = types[0];
    expect(text?.isActive?.(state)).toBe(true);
  });

  test("an extension's own paragraph type stands, and a schema without a paragraph gets none", () => {
    const own = { id: "text", title: "Body", group: "text", node: "paragraph", keys: "Mod-Alt-0" };
    expect(blockTypesOf(createState(union(basics(), blockTypes.of(own))))).toEqual([own]);
    const noParagraph = union(defineNodes({ doc: { content: "heading+" } }), text(), heading());
    expect(blockTypesOf(createState(noParagraph))).toEqual([]);
  });

  test("Text turns a heading back into a paragraph", () => {
    const view = mount(basics(), "<h1>x</h1>");
    const text = blockTypesOf(view.state).find((type) => type.id === "text");
    expect(text?.turnInto?.(view.state, view.dispatch, view)).toBe(true);
    expect(view.state.doc.toString()).toBe('doc(paragraph("x"))');
  });
});

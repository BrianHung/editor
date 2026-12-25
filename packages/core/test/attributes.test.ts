import { stateOf, tagged } from "@editor-components/test-utils";
import { Schema } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, describe, expect, test } from "vitest";
import {
  Compartment,
  contentAttributes,
  createState,
  markAttributes,
  markSpecs,
  nodeAttributes,
  nodeContext,
  nodeSpecs,
  plugin,
  StateEffect,
  union,
} from "../src";
import { dispatchTransaction, resolveExtension } from "../src/binding";
import { htmlOf } from "../src/serialize";

const specs = {
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
    heading: {
      attrs: { level: { default: 1 } },
      content: "text*",
      group: "block",
      toDOM: (node) => [`h${node.attrs.level}`, 0],
      parseDOM: [{ tag: "h2", attrs: { level: 2 } }],
    },
    // An underscore in a name, to see it drawn kebab-case.
    block_quote: { content: "block+", group: "block", toDOM: () => ["blockquote", 0], parseDOM: [{ tag: "blockquote" }] },
    text: {},
  },
  marks: { em: { toDOM: () => ["em", { class: "own" }, 0], parseDOM: [{ tag: "em" }] } },
} satisfies ConstructorParameters<typeof Schema>[0];

const looks = union(
  nodeAttributes.of({ heading: (node) => ({ class: `level-${node.attrs.level}` }) }),
  nodeAttributes.of({ heading: { class: "title", style: "margin: 0" } }),
  markAttributes.of({ em: { class: "italic" } }),
);
const content = "<h2>Hi <em>there</em></h2><p>one</p>";

let views: EditorView[] = [];
afterEach(() => {
  for (const view of views) view.destroy();
  views = [];
});
const mount = (state: EditorState) => {
  const view = new EditorView(document.body.appendChild(document.createElement("div")), { state, dispatchTransaction });
  views.push(view);
  return view;
};

describe("view attributes are the view's", () => {
  const extension = union(nodeSpecs.of(specs.nodes), markSpecs.of(specs.marks), looks);
  const given = new Schema(specs);
  const derived = resolveExtension(union(nodeSpecs.of(given.spec.nodes.toObject()), markSpecs.of(given.spec.marks.toObject()))).schema;
  const states: [string, () => EditorState][] = [
    ["made from the extension", () => createState(extension, { content })],
    ["given", () => createState(extension, { schema: given, content })],
    ["derived from another", () => createState(extension, { schema: derived, content })],
  ];
  test.each(states)("a schema %s: drawn, but never in the HTML or clipboard", (_, make) => {
    const view = mount(make());
    const h2 = view.dom.querySelector("h2");
    expect(h2?.className).toBe("level-2 title");
    expect(h2?.getAttribute("style")).toBe("margin: 0px;");
    expect(view.dom.querySelector("em")?.className).toBe("own italic");
    expect(htmlOf(view.state.doc)).toBe('<h2>Hi <em class="own">there</em></h2><p>one</p>');
    const copied = view.serializeForClipboard(view.state.doc.slice(0, view.state.doc.content.size));
    expect(copied.dom.querySelector("h2")?.hasAttribute("class")).toBe(false);
    expect(copied.dom.querySelector("em")?.className).toBe("own");
    // Never through the spec: what a node is written as stays the schema's.
    expect(view.state.schema.nodes.heading?.spec.toDOM?.(view.state.doc.firstChild!)).toEqual(["h2", 0]);
  });

  test("an edit draws them again for the node it changed", () => {
    const view = mount(createState(extension, { content }));
    const h2 = view.state.doc.firstChild!;
    view.dispatch(view.state.tr.setNodeMarkup(0, undefined, { level: 3 }));
    expect(view.dom.querySelector("h3")?.className).toBe("level-3 title");
    view.dispatch(view.state.tr.insertText("!", 3));
    expect(view.dom.querySelector("h3")?.className).toBe("level-3 title");
    expect(h2.attrs.level).toBe(2);
  });

  test("a look swapped through a compartment while the editor runs", () => {
    const look = Compartment.define("look");
    const view = mount(createState(union(nodeSpecs.of(specs.nodes), markSpecs.of(specs.marks), look.of(looks)), { content }));
    expect(view.dom.querySelector("h2")?.className).toBe("level-2 title");
    const other = union(nodeAttributes.of({ heading: { class: "plain" } }), markAttributes.of({ em: { class: "slanted" } }));
    view.dispatch(StateEffect.add(view.state.tr, look.reconfigure(other)));
    expect(view.dom.querySelector("h2")?.className).toBe("plain");
    expect(view.dom.querySelector("em")?.className).toBe("own slanted");
    view.dispatch(StateEffect.add(view.state.tr, look.reconfigure(union())));
    expect(view.dom.querySelector("h2")?.hasAttribute("class")).toBe(false);
    expect(view.dom.querySelector("em")?.className).toBe("own");
  });

  test("root attributes join a plugin's and follow the state", () => {
    const look = Compartment.define("look");
    const own = new Plugin({ props: { attributes: { class: "own", "data-own": "" } } });
    const extension = union(
      nodeSpecs.of(specs.nodes),
      plugin.of(own),
      look.of(contentAttributes.of({ class: "prose", style: "color: red" })),
      contentAttributes.of((state) => ({ class: "text", "data-empty": state.doc.textContent ? undefined : "" })),
    );
    const view = mount(createState(extension, { content: "<p></p>" }));
    expect(view.dom.className.split(" ").sort()).toEqual(["ProseMirror", "own", "prose", "text"]);
    expect(view.dom.style.color).toBe("red");
    expect(view.dom.hasAttribute("data-empty")).toBe(true);
    view.dispatch(view.state.tr.insertText("a", 1));
    expect(view.dom.hasAttribute("data-empty")).toBe(false);
    view.dispatch(StateEffect.add(view.state.tr, look.reconfigure(contentAttributes.of({ class: "plain" }))));
    expect(view.dom.className.split(" ").sort()).toEqual(["ProseMirror", "own", "plain", "text"]);
    expect(view.dom.style.color).toBe("");
  });
});

describe("where each block sits", () => {
  const extension = union(nodeSpecs.of(specs.nodes), markSpecs.of(specs.marks), nodeContext());
  const { doc, p, h2, block_quote: quote } = tagged<"block_quote">(extension);
  /** Each block's context attributes, by its text, as the view draws them. */
  const contextOf = (view: EditorView) =>
    [...view.dom.querySelectorAll("p, h2, blockquote")].map((el) => [
      el.tagName === "BLOCKQUOTE" ? "quote" : el.textContent,
      Object.fromEntries([...el.attributes].filter((a) => a.name.startsWith("data-")).map((a) => [a.name, a.value])),
    ]);

  test("is drawn on each block, and nowhere in the document's HTML", () => {
    const view = mount(stateOf(extension, doc(p("a"), quote(p("b"), quote(p("c"))), p("d"))));
    expect(contextOf(view)).toEqual([
      ["a", { "data-first": "" }],
      ["quote", { "data-after": "paragraph" }],
      ["b", { "data-in": "block-quote", "data-first": "" }],
      ["quote", { "data-in": "block-quote", "data-depth": "1", "data-last": "", "data-after": "paragraph" }],
      ["c", { "data-in": "block-quote block-quote", "data-first": "", "data-last": "" }],
      ["d", { "data-last": "", "data-after": "block-quote" }],
    ]);
    expect(htmlOf(view.state.doc)).not.toContain("data-");
  });

  test("names the level of a heading before a block", () => {
    // a look spaces a block after a second-level heading by data-[after=heading-2]; data-[after^=heading] is after any
    const view = mount(stateOf(extension, doc(h2("h"), p("a"), p("b"))));
    const after = [...view.dom.querySelectorAll("h2, p")].map((el) => [el.textContent, el.getAttribute("data-after")]);
    expect(after).toEqual([
      ["h", null],
      ["a", "heading-2"],
      ["b", "paragraph"],
    ]);
  });

  test("follows edits as a view drawn afresh would draw it", () => {
    const view = mount(stateOf(extension, doc(p("a"), quote(p("b"), p("c")), p("d"))));
    const { schema } = view.state;
    const para = (text: string) => schema.nodes.paragraph!.create(null, schema.text(text));
    const edits = [
      () => view.state.tr.insert(0, para("first")),
      () => view.state.tr.delete(0, view.state.doc.firstChild!.nodeSize),
      () => view.state.tr.insert(view.state.doc.content.size, para("last")),
      () => view.state.tr.split(view.state.doc.resolve(6).pos),
      () => view.state.tr.insertText("x", 2),
      () => view.state.tr.delete(4, 9),
    ];
    for (const edit of edits) {
      view.dispatch(edit());
      const fresh = mount(createState(extension, { schema, content: view.state.doc }));
      expect(contextOf(view)).toEqual(contextOf(fresh));
    }
  });
});

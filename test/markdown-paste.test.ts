import { markdownOf } from "@editor-components/markdown";
import { setup } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { pageExtension, START } from "./fuzz/page";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** Paste plain text, as from a Markdown file: no HTML with it. */
const paste = (view: ReturnType<typeof setup>["view"], text: string) => {
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") },
  });
  view.dom.dispatchEvent(event);
};

/** A block as its type and the attributes that make it that kind: a heading's level, an item's kind. */
const kind = (node: Node) => [node.type.name, node.attrs.level ?? node.attrs.kind ?? null];

// Markdown was read as a whole document wherever it came from, so a pasted `# Heading` became the
// page's title, then a paragraph: rules for documents (front matter, the title) ran on a paste.
test("a block's Markdown pasted into a page reads as in a document", () => {
  // a person copies each kind of block as Markdown and pastes it between two paragraphs of a page
  const source = setup(pageExtension, `<h1 data-node="title">Source</h1><h1>Heading 1</h1>${START}`);
  const blocks: Node[] = [];
  source.view.state.doc.forEach((node, _, index) => void (index > 0 && blocks.push(node)));
  const markdown = markdownOf(source.view.state);
  source.destroy();
  for (const block of blocks) {
    const text = markdown.serializer.serialize(block.type.schema.topNodeType.create(null, block), { tightLists: true });
    const editor = (current = setup(pageExtension, `<h1 data-node="title">Page</h1><p>Before</p><p></p><p>After</p>`));
    const { view } = editor;
    const empty = view.state.doc.child(0).nodeSize + view.state.doc.child(1).nodeSize + 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, empty)));
    paste(view, text);
    const { doc } = view.state;
    expect(doc.child(0).textContent, text).toBe("Page");
    // As a document's body reads it, with its title given: a plain item's Markdown is its line.
    const read = markdown.parse(`---\ntitle: Page\n---\n\n${text}`).child(1);
    expect(kind(doc.child(2)), text).toEqual(kind(read));
    if (block.type.name === "heading") expect(kind(read)).toEqual(kind(block));
    editor.destroy();
    current = undefined;
  }
});

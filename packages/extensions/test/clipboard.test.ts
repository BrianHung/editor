import { expect, test, describe } from "vitest";
import { blockJSONToHTML } from "../src/clipboard/block-json";
import { pageSetup } from "./setup";
import { setup, tagged } from "@editor-components/test-utils";
import { TextSelection, type EditorState } from "prosemirror-state";
import { COPIED_FROM, clipboard, clipboardText, type PastedBlock, type PastedBlockContext } from "../src/clipboard";
import { doc } from "../src/doc";
import { paragraph } from "../src/paragraph";
import { union } from "@editor-components/core";
import { flatList } from "../src/flat-list";
import { checklist } from "../src/checklist";
import { list } from "../src/list";

// A package adding another editor's format, as one would from outside: it merges a source into
// `PasteSources` through the public entry, reads its own clipboard type, and its parsers, typed by its
// own block, run when that type is pasted.
interface WikiBlock extends PastedBlock {
  markup: string;
}
declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    wiki: { block: WikiBlock; context: PastedBlockContext<WikiBlock> };
  }
}

describe("block JSON that holds itself", () => {
  // The JSON is read as untrusted, but a block listed among its own children recurses forever.
  test("a self-containing block doesn't overflow the stack", () => {
    const json = JSON.stringify({
      blocks: [{ blockId: "a", blockSubtree: { block: { a: { value: { type: "text", properties: { title: [["x"]] }, content: ["a"] } } } } }],
    });
    expect(() => blockJSONToHTML(json, document)).not.toThrow();
  });
});

describe("block JSON with shared children", () => {
  // The clipboard's JSON is untrusted (any page can put this type on the clipboard in its copy
  // handler). `children` guards only against a block listed under itself, so blocks listing the same
  // child many times fan out exponentially: 7 blocks below make 10^6 paragraphs, and a paste hangs.

  test("a block listed under many parents is written once", () => {
    const block: Record<string, unknown> = {};
    const levels = 6;
    for (let i = 0; i <= levels; i++) {
      const content = i < levels ? Array(10).fill(`b${i + 1}`) : [];
      block[`b${i}`] = { value: { type: "text", properties: { title: [[`level ${i}`]] }, content } };
    }
    const json = JSON.stringify({ blocks: [{ blockId: "b0", blockSubtree: { block } }] });
    const started = performance.now();
    const html = blockJSONToHTML(json, document) ?? "";
    const paragraphs = html.match(/<p>/g)?.length ?? 0;
    expect(paragraphs).toBeLessThanOrEqual(levels + 1);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("copying flat items", () => {
  // `portable` marks the first element as copied from here, then `flatItemsAsLists` replaces that
  // element (a flat list's item) with a new <ul>/<ol> that doesn't carry the mark. The paste then runs
  // the Word/Google Docs/Notion clean-ups on this editor's own HTML: `headings` strips bold that
  // covers a whole heading.
  test("a copy starting with a flat item pastes back the same", () => {
    // a copy that starts with a flat list's item pastes back into the same editor as it was
    const extension = pageSetup({ lists: "flat" });
    const { doc, list, p, h2, strong } = tagged<"list" | "strong">(extension);
    const ed = setup(extension, doc(list(p("item")), h2(strong("All bold"))));
    const { view } = ed;
    const copied = view.state.doc.slice(0, view.state.doc.content.size);
    const { dom } = view.serializeForClipboard(copied);
    expect(dom.querySelector(`[${COPIED_FROM}]`)).not.toBeNull();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
    view.pasteHTML(dom.innerHTML, new Event("paste") as ClipboardEvent);
    expect(view.state.doc.lastChild?.toString()).toBe('heading(strong("All bold"))');
    ed.destroy();
  });
});

describe("copying flat numbered items", () => {
  test("a partial flat numbered copy counts from its first item", () => {
    // part of a flat numbered list counts from the first item copied, as a nested one does
    const flat = union(doc(), paragraph(), flatList(), clipboard({ plainText: "lines" }));
    const b = tagged<"list">(flat);
    const item = (text: string) => b.list({ kind: "ordered" }, b.p(text));
    const ed = setup(flat, b.doc(item("one"), item("two"), item("three"), item("four")));
    // From inside "three" to inside "four".
    let from = 0;
    let to = 0;
    ed.view.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "three") from = pos;
      if (node.isText && node.text === "four") to = pos + 2;
    });
    ed.select(from, to);
    const { selection } = ed.view.state;
    expect(clipboardText(selection.content(), "lines", selection.$from)).toBe("3. three\n4. fo");
    ed.destroy();
  });
});

describe("copying to-dos as lines", () => {
  // `lines()` (clipboard/copy.ts:120) gives a flat list's to-do the bullet's "- " and a to-do block no
  // marker at all, so the same two to-dos copy as different text in the two list models, and neither
  // says which is ticked. Markdown's own copy writes `- [x] `.
  test.each([
    ["nested", union(list(), checklist())],
    ["flat", flatList()],
  ])("copied as lines, to-dos keep their boxes (%s lists)", (_name, lists) => {
    const ed = setup(
      union(doc(), paragraph(), lists, clipboard({ plainText: "lines" })),
      `<ul><li><input type="checkbox" checked> done</li><li><input type="checkbox"> todo</li></ul>`,
    );
    const page = ed.view.state.doc;
    expect(clipboardText(page.slice(0, page.content.size), "lines", page.resolve(0))).toBe("- [x] done\n- [ ] todo");
    ed.destroy();
  });

  // Part of one block is its words alone, even where the block (a to-do) is a textblock that takes a marker whole.
  test("a word copied from a to-do is the word alone", () => {
    const ed = setup(
      union(doc(), paragraph(), checklist(), clipboard({ plainText: "lines" })),
      `<div data-node="checklist-item" data-checked="false"><span data-slot="checklist-text">Buy milk</span></div>`,
    );
    ed.select(5, 9);
    const { selection } = ed.view.state;
    expect(clipboardText(selection.content(), "lines", selection.$from)).toBe("milk");
    ed.destroy();
  });
});

describe("pasting another editor's to-dos", () => {
  const b = tagged(pageSetup());

  // Every ProseMirror app's clipboard HTML has `data-pm-slice`; only this editor's own is marked as
  // copied from it, so HTML from other ProseMirror apps (to-dos from an issue tracker) still goes
  // through the cleaners.

  const linear =
    '<ul data-type="todo_list"><li data-type="todo_item" data-done="false"><span></span><div><p>t1</p></div></li><li data-type="todo_item" data-done="true"><span></span><div><p>t2</p></div></li></ul>';

  function paste(html: string) {
    const ed = setup(pageSetup(), b.doc(b.p()));
    ed.select(1);
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
    });
    ed.view.dom.dispatchEvent(event);
    const out = ed.doc();
    ed.destroy();
    return out;
  }

  test("control: foreign to-dos without the attribute paste", () => {
    expect(paste(linear)).toContain('checklist_item("t1"), checklist_item("t2")');
  });

  test("foreign to-dos with data-pm-slice paste as to-dos", () => {
    const copied = linear.replace("<ul ", '<ul data-pm-slice="1 1 []" ');
    expect(paste(copied)).toContain('checklist_item("t1"), checklist_item("t2")');
  });
});

describe("pasting toggles between list kinds", () => {
  // Content moves between the flat and nested list schemas as HTML: a flat toggle copied as a list is
  // read by the nested schema as a toggle list, as a nested one is by the flat schema.

  function paste(view: ReturnType<typeof setup>["view"], html: string) {
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
    });
    view.dom.dispatchEvent(event);
  }

  const copyAll = (ed: ReturnType<typeof setup>) => {
    const { doc } = ed.view.state;
    return ed.view.serializeForClipboard(doc.slice(0, doc.content.size)).dom.innerHTML;
  };

  test("control: a nested toggle pastes into flat lists", () => {
    const from = setup(pageSetup(), `<ul data-node="toggle-list"><li><p>t</p><p>body</p></li></ul>`);
    const into = setup(pageSetup({ lists: "flat" }), ({ doc, p }) => doc(p()));
    into.select(1);
    paste(into.view, copyAll(from));
    expect(into.doc()).toBe('doc(list(paragraph("t"), paragraph("body")))');
    expect(into.view.state.doc.firstChild?.attrs.kind).toBe("toggle");
    from.destroy();
    into.destroy();
  });

  test("a flat toggle pastes into nested lists", () => {
    const from = setup(pageSetup({ lists: "flat" }), `<ul><li data-list-kind="toggle"><p>t</p><p>body</p></li></ul>`);
    const into = setup(pageSetup(), ({ doc, p }) => doc(p()));
    into.select(1);
    paste(into.view, copyAll(from));
    expect(into.doc()).toBe('doc(toggle_list(list_item(paragraph("t"), paragraph("body"))))');
    from.destroy();
    into.destroy();
  });
});

describe("paste sources", () => {
  const WIKI = "text/x-wiki-blocks";

  function wikiToHTML(data: string, doc: Document, state: EditorState): string | null {
    const blocks: WikiBlock[] = data.split("\n").map((markup, i) => ({ id: String(i), type: "line", markup }));
    const parser = clipboard.parsersOf(state, "wiki").blocks.find((each) => each.type === "line");
    if (!parser) return null;
    const ctx: PastedBlockContext<WikiBlock> = {
      el(tag, attrs = {}, ...children) {
        const node = doc.createElement(tag);
        for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
        node.append(...children);
        return node;
      },
      children: () => [],
    };
    const out = doc.createElement("div");
    for (const block of blocks) out.append(...parser.toHTML(block, ctx));
    return out.innerHTML;
  }

  test("a custom paste source uses its own parsers", () => {
    const { view } = setup(
      union(
        doc(),
        paragraph(),
        clipboard(),
        clipboard.sourceReader.of({ source: "wiki", type: WIKI, toHTML: wikiToHTML }),
        clipboard.blockParser.of({ source: "wiki", type: "line", toHTML: (block, ctx) => [ctx.el("p", {}, `~${block.markup}`)] }),
      ),
      ({ doc, p }) => doc(p()),
    );
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: {
        types: [WIKI, "text/plain"],
        files: [],
        items: [],
        getData: (type: string) => ({ [WIKI]: "one\ntwo", "text/plain": "one two" })[type] ?? "",
      },
    });
    view.dom.dispatchEvent(event);
    expect(view.state.doc.textContent).toBe("~one~two");
  });
});

describe("pasting from a code editor", () => {
  const b = tagged(pageSetup());

  // Monaco (vscode.dev, github.dev, StackBlitz…) in a browser can put only text/html and text/plain on
  // the clipboard, not `vscode-editor-data`: its HTML is a monospace `white-space: pre` <div> of <div>
  // lines. `monospaceCode` reads only <p> lines as a code block, and wraps the whole <div> in <code>.
  const MONACO = `<meta charset='utf-8'><div style="color: #cccccc;background-color: #1f1f1f;font-family: Menlo, Monaco, 'Courier New', monospace;font-weight: normal;font-size: 12px;line-height: 18px;white-space: pre;"><div><span style="color: #569cd6;">const</span><span style="color: #cccccc;"> a = 1;</span></div><div><span style="color: #cccccc;">    go();</span></div></div>`;

  test("code copied from Monaco in a browser pastes as a code block", () => {
    const ed = setup(pageSetup(), b.doc(b.p()));
    ed.select(1);
    const data: Record<string, string> = { "text/html": MONACO, "text/plain": "const a = 1;\n    go();" };
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { types: Object.keys(data), files: [], items: [], getData: (type: string) => data[type] ?? "" },
    });
    ed.view.dom.dispatchEvent(event);
    expect(ed.view.state.doc.firstChild?.type.name).toBe("code_block");
    expect(ed.view.state.doc.firstChild?.textContent).toBe("const a = 1;\n    go();");
    ed.destroy();
  });
});

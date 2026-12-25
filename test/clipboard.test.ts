import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { nodeSpecs, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { codeBlock } from "@editor-components/code-block";
import { table } from "@editor-components/table";
import { setup, tagged } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";
import { baseKeymap } from "@editor-components/extensions/base-keymap";
import { blockActions } from "@editor-components/extensions/block-actions";
import { blockKeys } from "@editor-components/extensions/block-keys";
import { blockquote } from "@editor-components/extensions/blockquote";
import { bold } from "@editor-components/extensions/bold";
import { callout } from "@editor-components/extensions/callout";
import { checklist } from "@editor-components/extensions/checklist";
import { clickBelow } from "@editor-components/extensions/click-below";
import { clipboard, clipboardText, normalizePastedHTML } from "@editor-components/extensions/clipboard";
import { code } from "@editor-components/extensions/code";
import { compositionSpan } from "@editor-components/extensions/composition-span";
import { doc } from "@editor-components/extensions/doc";
import { dropIndicator } from "@editor-components/extensions/drop-indicator";
import { gapCursor } from "@editor-components/extensions/gap-cursor";
import { hardBreak } from "@editor-components/extensions/hard-break";
import { heading } from "@editor-components/extensions/heading";
import { history } from "@editor-components/extensions/history";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { inactiveSelection } from "@editor-components/extensions/inactive-selection";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { selectionSync } from "@editor-components/extensions/selection-sync";
import { strike } from "@editor-components/extensions/strike";
import { subscript } from "@editor-components/extensions/subscript";
import { superscript } from "@editor-components/extensions/superscript";
import { collapsibleHeading } from "@editor-components/extensions/collapsible-heading";
import { collapsibleList } from "@editor-components/extensions/collapsible-list";
import { underline } from "@editor-components/extensions/underline";
import { flatList } from "@editor-components/extensions/flat-list";
import { blockJSON, blockJSONToHTML } from "@editor-components/extensions/clipboard/block-json";
import { color, type Palette } from "@editor-components/extensions/color";

/** Notion's palette, as the demo has it: the colors pasted ones are matched to. */
const palette: Palette = {
  gray: { color: "rgb(125 122 117)", background: { light: "rgb(240 239 237)", dark: "rgb(56 56 54)" } },
  brown: { color: "rgb(159 118 90)", background: { light: "rgb(245 237 233)", dark: "rgb(69 54 45)" } },
  orange: { color: "rgb(210 123 45)", background: { light: "rgb(251 235 222)", dark: "rgb(83 54 31)" } },
  yellow: { color: "rgb(203 148 52)", background: { light: "rgb(249 243 220)", dark: "rgb(80 68 37)" } },
  green: { color: "rgb(80 148 110)", background: { light: "rgb(232 241 236)", dark: "rgb(38 61 48)" } },
  blue: { color: "rgb(56 125 201)", background: { light: "rgb(229 242 252)", dark: "rgb(35 56 80)" } },
  purple: { color: "rgb(154 107 180)", background: { light: "rgb(243 235 249)", dark: "rgb(60 45 71)" } },
  pink: { color: "rgb(193 76 138)", background: { light: "rgb(250 233 241)", dark: "rgb(78 43 60)" } },
  red: { color: "rgb(207 81 72)", background: { light: "rgb(252 233 231)", dark: "rgb(80 44 41)" } },
};

/** An image block that keeps where its picture is from, standing in for the media package's. */
const image = nodeSpecs.of({
  image: {
    group: "block",
    attrs: { src: { default: "" } },
    parseDOM: [{ tag: "img[src]", getAttrs: (dom) => ({ src: dom.getAttribute("src") }) }],
    toDOM: (node) => ["img", { src: node.attrs.src }],
  },
});

const FIXTURES = join(__dirname, "../packages/extensions/test/fixtures/paste");
const read = (path: string) => readFileSync(join(FIXTURES, path), "utf8");
const readIf = (path: string) => (existsSync(join(FIXTURES, path)) ? read(path) : undefined);

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** `basicSetup`, copied to match pasted colors to the palette and write it in copied HTML, with Notion's paste and more blocks. */
const extension = union(
  doc(),
  paragraph(),
  heading(),
  list(),
  collapsibleList(),
  checklist(),
  collapsibleHeading(),
  blockquote({ trigger: '"' }),
  codeBlock(),
  horizontalRule(),
  hardBreak(),
  bold(),
  italic(),
  underline(),
  strike(),
  code(),
  subscript(),
  superscript(),
  color({ paste: color.matchPalette(palette) }),
  link(),
  clipboard({ colors: { palette, scheme: "light" } }),
  history(),
  selectionSync(),
  blockKeys(),
  blockActions(),
  inactiveSelection(),
  compositionSpan(),
  gapCursor(),
  dropIndicator(),
  clickBelow(),
  baseKeymap(),
  clipboard.sourceReader.of(blockJSON),
  callout(),
  table(),
  image,
);
const editor = (content: Parameters<typeof setup>[1] = ({ doc, p }) => doc(p())) => (current = setup(extension, content));

/** Paste clipboard data, as a paste event carries it. */
function paste(view: ReturnType<typeof setup>["view"], data: Record<string, string | undefined>) {
  const types = Object.keys(data).filter((type) => data[type] !== undefined);
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { types, files: [], items: [], getData: (type: string) => data[type] ?? "" },
  });
  view.dom.dispatchEvent(event);
}

/** A fixture pasted into an empty page: its HTML, its plain text and Notion's blocks when they were captured. */
function pasteFixture(name: string) {
  const ed = editor();
  ed.select(1);
  paste(ed.view, {
    "text/html": read(`${name}.html`),
    "text/plain": readIf(`${name}.txt`),
    "text/_notion-blocks-v3-production": readIf(`${name}.notion-blocks.json`),
  });
  return ed.view.state.doc;
}

const blocks = (doc: Node) => doc.content.content.map((node) => node.toString());
const names = (doc: Node) => doc.content.content.map((node) => node.type.name);

/** Every captured clipboard pasted, its document checked against the one kept beside it. */
describe("pasted from other apps, each fixture as a document", () => {
  const fixtures = ["word", "google-docs", "notion", "github", "web"].flatMap((dir) =>
    readdirSync(join(FIXTURES, dir))
      .filter((file) => file.endsWith(".html"))
      .map((file) => `${dir}/${file.replace(/\.html$/, "")}`),
  );
  test.each(fixtures)("%s", async (name) => {
    const doc = pasteFixture(name);
    await expect(`${JSON.stringify(doc.toJSON(), null, 2)}\n`).toMatchFileSnapshot(join(FIXTURES, `${name}.doc.json`));
  });
});

describe("desktop word processor", () => {
  test("list paragraphs become lists without drawn markers", () => {
    // list paragraphs become nested numbered and bulleted lists, without their drawn markers
    const doc = pasteFixture("word/windows-nested-list");
    expect(blocks(doc)).toEqual([
      'ordered_list(list_item(paragraph("Parent 1"), ordered_list(list_item(paragraph("Parent 1 Child 1"), ordered_list(list_item(paragraph("Parent 1 Child 1 Grandchild 1")), list_item(paragraph("Parent 1 Child 1 Grandchild 2")), list_item(paragraph("Parent 1 Child 1 Grandchild 3")))), list_item(paragraph("Parent 1 Child 2")))), list_item(paragraph("Parent 2"), ordered_list(list_item(paragraph("Parent 2 Child 1")))))',
    ]);
  });

  test("symbol-font bullets are bullets", () => {
    // bullets drawn with symbol fonts are bullets, and a numbered list inside them is numbered
    const doc = pasteFixture("word/symbol-bullets");
    expect(doc.child(0).toString()).toMatch(
      /^bullet_list\(list_item\(paragraph\("Nested List A"\), bullet_list\(list_item\(paragraph\("Nested Lists A1"\), ordered_list\(/,
    );
    expect(doc.textContent).not.toMatch(/[·§]/);
  });

  test("lists from the Mac edition", () => {
    const doc = pasteFixture("word/mac-numbered-and-outline-lists");
    expect(names(doc).filter((name) => name !== "paragraph")).toEqual(["ordered_list", "ordered_list", "bullet_list"]);
    expect(doc.child(3).toString()).toBe(
      'ordered_list(list_item(paragraph("Outline numbered 1"), ordered_list(list_item(paragraph("Outline numbered 1.a")), list_item(paragraph("Outline numbered 1.b")))), list_item(paragraph("Outline numbered 2")))',
    );
  });

  test("tables keep cells; numbered headings stay headings", () => {
    // tables keep their cells, each cell's paragraphs as lines; numbered headings stay headings
    for (const name of ["word/mac-guide", "word/online-guide"]) {
      const doc = pasteFixture(name);
      const table = doc.content.content.find((node) => node.type.name === "table")!;
      expect(
        table
          .child(0)
          .child(0)
          .toString()
          .replace(/\u00a0/g, " "),
      ).toMatch(/^table_cell\(strong\("Title"\), hard_break, "Use sentence case\. Max 70 characters\. ?"\)$/);
      expect(blocks(doc)).toContain('heading("Create a new App SDK app")');
      // Lines in a monospace font are a code block, without the color they were set in.
      expect(blocks(doc)).toContain('code_block("Terminal: \\ncd my-cool-project")');
    }
  });

  test("web edition lists join, spaces trim, links stay links", () => {
    // Word for the web's one-item lists join up, its trailing spaces go, and links are only links
    const doc = pasteFixture("word/online-guide");
    const list = doc.content.content.find((node) => node.type.name === "bullet_list" && node.childCount > 1)!;
    expect(
      list
        .child(0)
        .toString()
        .replace(/\u00a0/g, " "),
    ).toBe('list_item(paragraph("Select ", strong("yes"), " when asked to install the sanity package"))');
    expect(
      doc
        .child(0)
        .toString()
        .replace(/\u00a0/g, " "),
    ).toBe('paragraph("Status: ", strong(color("[DRAFT]")))');
    expect(
      doc
        .child(2)
        .toString()
        .replace(/\u00a0/g, " "),
    ).toBe('bullet_list(list_item(paragraph(link("John Doe"), " added initial draft")))');
  });
});

describe("online word processor", () => {
  test("styled runs become marks, code stays code", () => {
    const doc = pasteFixture("google-docs/document");
    expect(blocks(doc).slice(0, 5)).toEqual([
      'heading("Paste fixture")',
      'heading("Marks")',
      'paragraph("Plain, ", strong("bold"), ", ", em("italic"), ", ", underline("underline"), ", ", strike("strike"), ", ", code("inline code"), " and a ", link("link"), ".")',
      'paragraph(color("Red text"), ", ", color("yellow highlight"), " and ", color("off-palette purple"), ".")',
      'heading("Lists")',
    ]);
    const colors = doc
      .child(3)
      .content.content.filter((n) => n.marks.length)
      .map((n) => n.marks[0]!.attrs);
    expect(colors).toEqual([
      { color: "red", background: null },
      { color: null, background: "yellow" },
      { color: "purple", background: null },
    ]);
    expect(blocks(doc)).toContain('code_block("const x = 1;\\nconsole.log(x);")');
  });

  test("lists nest, to-dos and dividers come in clean", () => {
    // nested lists nest, to-dos are to-dos without their box images or strike, and a divider has no empty lines around it
    const doc = pasteFixture("google-docs/document");
    expect(blocks(doc)).toContain(
      'bullet_list(list_item(paragraph("Bullet one"), bullet_list(list_item(paragraph("Nested two"), bullet_list(list_item(paragraph("Nested three")))))), list_item(paragraph("Bullet back")))',
    );
    const todos = doc.content.content.filter((node) => node.type.name === "checklist_item");
    expect(todos.map((todo) => [todo.textContent, todo.attrs.checked, todo.firstChild!.marks.length])).toEqual([
      ["Done task", true, 0],
      ["Open task", false, 0],
    ]);
    const names_ = names(doc);
    const hr = names_.indexOf("horizontal_rule");
    expect([names_[hr - 1], names_[hr + 1]]).toEqual(["image", "paragraph"]);
    expect(doc.child(hr + 1).textContent).toBe("Last paragraph.");
    expect(names_.at(-1)).toBe("paragraph");
    expect(doc.lastChild!.textContent).toBe("Last paragraph.");
  });

  test("a table with merged cells stays one table, its spans kept", () => {
    const doc = pasteFixture("google-docs/document");
    const table = doc.content.content.find((node) => node.type.name === "table")!;
    expect(table.childCount).toBe(4);
    expect(table.child(1).child(1).attrs.colspan).toBe(2);
    expect(table.child(2).child(0).attrs.rowspan).toBe(2);
  });

  test("nested to-dos follow; cell paragraphs become lines", () => {
    expect(blocks(pasteFixture("google-docs/checklist-nested"))).toEqual([
      'checklist_item("done")',
      'checklist_item("todo")',
      'checklist_item("done")',
      'checklist_item("todo")',
      'checklist_item("todo")',
    ]);
    expect(blocks(pasteFixture("google-docs/table"))).toEqual([
      'table(table_row(table_cell("a"), table_cell("b", hard_break, "b"), table_cell("c")), table_row(table_cell("d"), table_cell("e"), table_cell("f")))',
    ]);
  });

  test("a link is a link, not underlined and blue too", () => {
    const doc = pasteFixture("google-docs/email-draft");
    expect(doc.child(1).toString()).toBe(
      'paragraph("Hi Sam, here is a ", strong("bold"), " point, an ", em("italic"), " one, and ", link("a link"), ".  Two spaces.")',
    );
  });
});

describe("block-based notes app", () => {
  test("its blocks are read from its own clipboard data", () => {
    // its blocks are read from its own clipboard data: to-dos, toggles, callouts, colors, code and tables
    const doc = pasteFixture("notion/page");
    const list = blocks(doc);
    expect(list.slice(1, 4)).toEqual([
      'checklist_item(em("This is a haiku: …"))',
      'checklist_item("Done task")',
      'toggle_list(list_item(paragraph("Why now"), paragraph("Because the audit is Friday")))',
    ]);
    expect(list).toContain('callout(paragraph("Callout body"))');
    expect(list).toContain('code_block("const x = 1;\\nconsole.log(x);")');
    const code = doc.content.content.find((node) => node.type.name === "code_block")!;
    expect(code.attrs.language).toBe("javascript");
    const colored = doc.content.content.filter((node) => node.firstChild?.marks.some((mark) => mark.type.name === "color"));
    expect(colored.map((node) => [node.firstChild!.text, node.firstChild!.marks[0]!.attrs])).toEqual([
      ["Red", { color: null, background: "yellow" }],
      ["Red block", { color: "red", background: null }],
      ["Yellow background block", { color: null, background: "yellow" }],
    ]);
    const table = doc.content.content.find((node) => node.type.name === "table" && node.textContent.includes("Ada"))!;
    expect(table.child(0).child(0).type.name).toBe("table_header");
  });

  test("damaged blocks never throw; unreadable parts drop", () => {
    const page = JSON.parse(read("notion/page.notion-blocks.json"));
    let seed = 99;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return Math.floor((seed / 2 ** 31) * n);
    };
    const junk = [null, 0, "x", true, [], {}, [null], [[null]], { value: null }];
    /** `value` with one of its parts, at any depth, replaced by junk. */
    const damage = (value: unknown): unknown => {
      if (random(5) === 0 || value === null || typeof value !== "object") return junk[random(junk.length)];
      const copy: Record<string, unknown> | unknown[] = Array.isArray(value) ? [...value] : { ...value };
      const keys = Object.keys(copy);
      const key = keys[random(keys.length)];
      if (key !== undefined) (copy as Record<string, unknown>)[key] = damage((copy as Record<string, unknown>)[key]);
      return copy;
    };
    for (const json of ['{"blocks":[null]}', "null", "[]", '{"blocks":[{"blockId":"a","blockSubtree":{"block":{"a":null}}}]}'])
      expect(() => blockJSONToHTML(json, document)).not.toThrow();
    for (let round = 0; round < 500; round++) {
      let value: unknown = page;
      for (let i = 0; i < 1 + random(3); i++) value = damage(value);
      const json = JSON.stringify(value);
      expect(() => blockJSONToHTML(json, document), json.slice(0, 300)).not.toThrow();
    }
  });

  test("a placeholder for a missing node pastes as its text", () => {
    // a placeholder whose node the schema hasn't is its text: an equation's TeX, a date's day, nothing for a person
    const runs = [["Due "], ["‣", [["d", { type: "date", start_date: "2026-12-16" }]]], [" by "], ["‣", [["u", "u1"]]], [": "], ["⁍", [["e", "x^2"]]]];
    const json = JSON.stringify({ blocks: [{ blockId: "a", blockSubtree: { block: { a: { value: { type: "text", properties: { title: runs } } } } } }] });
    const ed = editor();
    ed.select(1);
    paste(ed.view, { "text/_notion-blocks-v3-production": json });
    expect(ed.view.state.doc.textContent).toBe("Due 2026-12-16 by : x^2");
  });

  test("its HTML alone still gives to-dos and a callout", () => {
    const ed = editor();
    ed.select(1);
    paste(ed.view, { "text/html": read("notion/page.html"), "text/plain": read("notion/page.txt") });
    const list = blocks(ed.view.state.doc);
    expect(list).toContain('checklist_item("Done task")');
    expect(list).toContain('checklist_item("Open task")');
    expect(list).toContain('callout(paragraph("Callout body"))');
    expect(blocks(pasteFixture("notion/small-page"))).toContain('checklist_item("Send invites")');
  });

  test("pasted as plain text (⌘⇧V), its blocks aren't read", () => {
    const ed = editor();
    ed.select(1);
    ed.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", shiftKey: true, bubbles: true }));
    paste(ed.view, {
      "text/html": read("notion/page.html"),
      "text/plain": read("notion/page.txt"),
      "text/_notion-blocks-v3-production": read("notion/page.notion-blocks.json"),
    });
    expect(blocks(ed.view.state.doc)).not.toContain('toggle_list(list_item(paragraph("Why now"), paragraph("Because the audit is Friday")))');
  });

  test("Shift held in one editor leaves another's paste alone", () => {
    // Shift held in one editor leaves another from the same extension pasting Notion's blocks
    const held = editor();
    held.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", shiftKey: true, bubbles: true }));
    const other = setup(extension, ({ doc, p }) => doc(p()));
    // One clipboard plugin, made once for the schema, in both.
    const pasting = (ed: typeof held) => ed.view.state.plugins.find((plugin) => plugin.props.handlePaste);
    expect(pasting(other)).toBe(pasting(held));
    other.select(1);
    paste(other.view, { "text/html": read("notion/page.html"), "text/_notion-blocks-v3-production": read("notion/page.notion-blocks.json") });
    expect(blocks(other.view.state.doc)).toContain('toggle_list(list_item(paragraph("Why now"), paragraph("Because the audit is Friday")))');
    other.destroy();
  });
});

describe("code hosts and web pages", () => {
  test("task lists are to-dos, code keeps language, styles drop", () => {
    // task lists are to-dos, code keeps its language, and a page's inline styles add nothing
    expect(blocks(pasteFixture("github/task-list"))).toEqual(['paragraph("checklist")', 'checklist_item("done")', 'checklist_item("todo")']);
    const readme = pasteFixture("github/readme");
    expect(readme.content.content.filter((node) => node.type.name === "code_block").map((node) => node.attrs.language)).toEqual(["bash", "tsx"]);
    const page = pasteFixture("web/chrome-page");
    expect(blocks(page).slice(0, 4)).toEqual([
      'heading("Paste fixture")',
      'heading("Marks")',
      'paragraph("Plain, ", strong("bold"), ", ", em("italic"), ", ", underline("underline"), ", ", strike("strike"), ", ", code("inline code"), " and a ", link("link"), ".")',
      'paragraph(color("Red text"), ", ", color("yellow highlight"), " and ", color("off-palette purple"), ".")',
    ]);
  });

  test("<details> is a toggle list", () => {
    expect(normalizePastedHTML("<details><summary>More</summary><p>Hidden</p></details>", document)).toBe(
      '<ul data-node="toggle-list"><li><p>More</p><p>Hidden</p></li></ul>',
    );
  });
});

describe("pasted colors", () => {
  test("colors map to the nearest palette name or drop", () => {
    // map to the nearest palette name, and black or white text, a dark page's background and far-off hues are dropped
    const match = color.matchPalette(palette);
    expect(
      ["#ff0000", "#e03e3e", "rgb(0, 0, 255)", "#7b61ff", "#000000", "#333", "#515870", "#ffffff", "transparent"].map((css) => match(css, "color")),
    ).toEqual(["red", "red", "blue", "purple", null, null, null, null, null]);
    expect(["#ffff00", "#fbf3db", "#e0e0e0", "#ffffff", "rgb(13, 17, 23)", "rgba(0, 0, 0, 0)"].map((css) => match(css, "background"))).toEqual([
      "yellow",
      "yellow",
      "gray",
      null,
      null,
      null,
    ]);
    expect(match("#999999", "color")).toBe("gray");
  });

  test("are dropped without a palette to match", () => {
    const ed = (current = setup(union(basicSetup(), table()), ({ doc, p }) => doc(p())));
    ed.select(1);
    paste(ed.view, { "text/html": read("google-docs/document.html") });
    expect(ed.view.state.doc.toString()).not.toContain("color(");
  });
});

/** Copy the whole document as the editor does. */
const copyAll = (ed: ReturnType<typeof setup>) => {
  const { doc } = ed.view.state;
  return ed.view.serializeForClipboard(doc.slice(0, doc.content.size));
};

describe("copied out", () => {
  const content = [
    "<h2>Plan</h2>",
    '<p>Some <strong>bold</strong> and <span data-color="red">red</span> words.</p>',
    "<ul><li><p>One</p><ul><li><p>Nested</p></li></ul></li><li><p>Two</p></li></ul>",
    '<ol start="3"><li><p>Three</p></li><li><p>Four</p></li></ol>',
    '<div data-node="checklist-item" data-checked="true"><div data-slot="checklist-text">Done</div></div>',
    '<div data-node="checklist-item" data-checked="false"><div data-slot="checklist-text">Open</div></div>',
    '<pre data-language="typescript"><code>const a = 1;</code></pre>',
    "<blockquote><p>Quoted</p></blockquote>",
    "<table><tr><th>Name</th><th>Role</th></tr><tr><td>Ada</td><td>Engineer</td></tr></table>",
  ].join("");

  test("as HTML other apps read", () => {
    // as HTML other apps read: lists, checkbox to-dos, code with its language, a bordered table, colors written out
    const ed = editor(content);
    const { dom } = copyAll(ed);
    const html = dom.innerHTML;
    expect(html).toContain('<ul data-slot="checklist-list"><li><input type="checkbox" checked=""> Done</li><li><input type="checkbox"> Open</li></ul>');
    expect(html).toContain('<pre data-language="typescript"><code data-slot="code-text" class="language-typescript">const a = 1;</code></pre>');
    expect(html).toMatch(/<table border="1" style="border-collapse: collapse;">/);
    expect(html).toContain("<th");
    expect(html).toMatch(/<span data-color="red" style="color: rgb\(207,? 81,? 72\);?">red<\/span>/);
    expect(html).toContain('<ol start="3">');
    expect(html).not.toContain("contenteditable");
  });

  test("as plain text, blocks a blank line apart", () => {
    const ed = editor(content);
    const words = [
      "Plan",
      "Some bold and red words.",
      "One",
      "Nested",
      "Two",
      "Three",
      "Four",
      "Done",
      "Open",
      "const a = 1;",
      "Quoted",
      "Name",
      "Role",
      "Ada",
      "Engineer",
    ];
    expect(copyAll(ed).text).toBe(words.join("\n\n"));
  });

  test("part of one block is its words alone", () => {
    const ed = editor(content);
    const { state } = ed.view;
    let from = 0;
    state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "Nested") from = pos;
    });
    ed.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, from + 1, from + 4)));
    expect(clipboardText(ed.view.state.selection.content())).toBe("est");
  });

  test("pastes back as the same document", () => {
    const ed = editor(content);
    const before = ed.view.state.doc;
    const { dom, text } = copyAll(ed);
    for (const html of [dom.innerHTML, dom.innerHTML.replace(/ data-pm-slice="[^"]*"/, "")]) {
      const into = setup(extension, ({ doc, p }) => doc(p()));
      into.select(1);
      paste(into.view, { "text/html": html, "text/plain": text });
      expect(into.view.state.doc.toJSON()).toEqual(before.toJSON());
      into.destroy();
    }
  });
});

describe("pasted text that needs a closer read", () => {
  /** A Google Docs line of code: a span in a monospace font that keeps its spaces. */
  const code = (text: string) => `<span style="font-family:'Roboto Mono',monospace;white-space:pre;white-space:pre-wrap;">${text}</span>`;
  const googleDocs = (html: string) => `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">${html}</b>`;

  test("pasted code keeps indentation and line breaks", () => {
    const ed = editor();
    paste(ed.view, { "text/html": googleDocs(`<p dir="ltr">${code("if (x) {")}</p><p dir="ltr">${code("    return x;")}</p><p dir="ltr">${code("}")}</p>`) });
    expect(blocks(ed.view.state.doc)[0]).toBe('code_block("if (x) {\\n    return x;\\n}")');
    const broken = editor();
    paste(broken.view, { "text/html": googleDocs(`<p dir="ltr">${code("a();")}<br>${code("b();")}</p>`) });
    expect(blocks(broken.view.state.doc)[0]).toBe('code_block("a();\\nb();")');
  });

  test("text both underlined and struck keeps both", () => {
    // text both underlined and struck out, as Google Docs and Word write it, keeps both
    const ed = editor();
    paste(ed.view, { "text/html": '<p><span style="text-decoration:underline line-through">x</span></p>' });
    expect(blocks(ed.view.state.doc)[0]).toBe('paragraph(underline(strike("x")))');
  });

  test("a to-do with blocks under it keeps them, after it", () => {
    expect(blocks(editor('<ul><li><input type="checkbox" checked> parent<ul><li><input type="checkbox"> child</li></ul></li></ul>').view.state.doc)).toEqual([
      'checklist_item("parent")',
      'checklist_item("child")',
    ]);
    expect(blocks(editor('<ul><li><p><input type="checkbox"> a</p><p>more</p></li></ul>').view.state.doc)).toEqual([
      'checklist_item("a")',
      'paragraph("more")',
    ]);
  });

  test("a list that starts with a to-do makes no empty bullet", () => {
    expect(blocks(editor('<ul><li><input type="checkbox"> a</li><li>plain</li></ul>').view.state.doc)).toEqual([
      'checklist_item("a")',
      'bullet_list(list_item(paragraph("plain")))',
    ]);
  });

  test("a to-do's block color pastes back with it", () => {
    const colored = () => union(doc(), paragraph(), checklist(), color({ types: ["checklist_item"] }), clipboard());
    const ed = (current = setup(
      colored(),
      '<div data-node="checklist-item" data-checked="true" data-background="red"><div data-slot="checklist-text">a</div></div>',
    ));
    const into = setup(colored(), copyAll(ed).dom.innerHTML);
    expect(into.view.state.doc.firstChild?.attrs).toMatchObject({ checked: true, background: "red" });
    into.destroy();
  });
});

describe("copied out, lists", () => {
  test("adjacent lists stay apart", () => {
    // lists side by side stay apart: numbered lists, and a toggle list beside a bulleted one
    for (const html of [
      '<ol><li><p>a</p></li></ol><ol start="3"><li><p>b</p></li></ol>',
      '<ul data-node="toggle-list"><li><p>a</p></li></ul><ul><li><p>b</p></li></ul>',
    ]) {
      const { view } = editor(html);
      const before = view.state.doc;
      expect(before.childCount, html).toBe(2);
      const { dom } = view.serializeForClipboard(before.slice(0, before.content.size));
      const into = setup(extension, dom.innerHTML);
      expect(into.view.state.doc.toJSON(), html).toEqual(before.toJSON());
      into.destroy();
    }
  });
});

describe("in a message box: no tables, a line per block", () => {
  /** A box's text, as a message has it: paragraphs and lists, no tables, copied a line per block. */
  const message = union(doc(), paragraph(), list(), bold(), clipboard({ plainText: "lines" }));

  test("a pasted table comes in as a Markdown table", () => {
    // a pasted table comes in as a Markdown table, a paragraph a row, never its cells fused
    const ed = (current = setup(message, ({ doc, p }) => doc(p())));
    ed.select(1);
    paste(ed.view, {
      "text/html": "<table><tr><th>Name</th><th>Age</th></tr><tr><td><b>Ada</b></td><td><p>3</p><p>6|7</p></td></tr><tr><td>Bo</td></tr></table>",
    });
    expect(ed.view.state.doc.toString()).toBe(
      'doc(paragraph("| Name | Age |"), paragraph("| --- | --- |"), paragraph("| Ada | 3 6\\\\|7 |"), paragraph("| Bo |  |"))',
    );
  });

  test('tableText "lines" pastes a line per row, tab-separated', () => {
    // with tableText: "lines", a pasted table comes in a line per row, its cells a tab apart
    const ed = (current = setup(union(doc(), paragraph(), clipboard({ tableText: "lines" })), ({ doc, p }) => doc(p())));
    ed.select(1);
    paste(ed.view, { "text/html": "<table><tr><th>Name</th><th>Age</th></tr><tr><td><p>Ada</p><p>L</p></td><td>36</td></tr></table>" });
    expect(ed.view.state.doc.toString()).toBe('doc(paragraph("Name\\tAge"), paragraph("Ada L\\t36"))');
    // A short row keeps its tabs, so its columns stay in line.
    const html = normalizePastedHTML("<table><tr><td>a</td><td>b</td><td>c</td></tr><tr><td>d</td></tr></table>", document, {
      tables: false,
      tableText: "lines",
    });
    expect([...new DOMParser().parseFromString(html, "text/html").body.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["a\tb\tc", "d\t\t"]);
  });

  test("with tables in the schema, a pasted table is a table", () => {
    const ed = editor();
    ed.select(1);
    paste(ed.view, { "text/html": "<table><tr><th>Name</th><th>Age</th></tr><tr><td>Ada</td><td>36</td></tr></table>" });
    expect(names(ed.view.state.doc)).toContain("table");
  });

  test("plain text copies a line per block with list markers", () => {
    const ed = (current = setup(
      message,
      '<p>plain <strong>bold</strong></p><ul><li><p>item</p><ul><li><p>sub</p></li></ul></li></ul><ol start="3"><li><p>three</p></li><li><p>four</p></li></ol><p>after</p>',
    ));
    expect(copyAll(ed).text).toBe("plain bold\n- item\n  - sub\n3. three\n4. four\nafter");
  });

  test("flat lists copy with markers, ordered numbers counting", () => {
    // flat lists are copied with their markers too, ordered items counting up from their order
    const flat = union(doc(), paragraph(), flatList(), clipboard({ plainText: "lines" }));
    const ed = (current = setup(
      flat,
      "<ul><li><p>a</p><ul><li><p>sub</p></li></ul></li><li><p>b</p></li></ul><ol><li><p>c</p></li><li><p>d</p></li></ol><p>after</p>",
    ));
    expect(copyAll(ed).text).toBe("- a\n  - sub\n- b\n1. c\n2. d\nafter");
  });

  test("two items selected text to text keep their markers", () => {
    // two items selected from one's text to the other's, the usual drag, keep their markers
    const ed = (current = setup(message, "<ul><li><p>one</p></li><li><p>two</p></li></ul>"));
    ed.select(3, 13);
    expect(clipboardText(ed.view.state.selection.content(), "lines")).toBe("- one\n- two");
  });

  test("two nested items selected from text keep one marker each", () => {
    const ed = (current = setup(message, "<ul><li><p>outer</p><ul><li><p>a1</p></li><li><p>b2</p></li></ul></li></ul>"));
    ed.select(11, 19);
    expect(clipboardText(ed.view.state.selection.content(), "lines", ed.view.state.selection.$from)).toBe("- a1\n- b");
  });

  test("part of an ordered list counts from the first item copied", () => {
    const ed = (current = setup(message, "<ol><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li><li><p>four</p></li></ol>"));
    ed.select(17, 28);
    expect(clipboardText(ed.view.state.selection.content(), "lines", ed.view.state.selection.$from)).toBe("3. three\n4. fo");
    expect(ed.view.serializeForClipboard(ed.view.state.selection.content()).text).toBe("3. three\n4. fo");
  });

  test("part of one list item is its words alone", () => {
    const ed = (current = setup(message, "<ul><li><p>item</p></li></ul>"));
    ed.select(5, 7);
    expect(clipboardText(ed.view.state.selection.content(), "lines")).toBe("em");
  });
});

// `monospaceCode`'s last pass wraps every element styled in a monospace font in `<code>`, a cell
// too: `<tr><code><td>` is not a table the HTML parser keeps (it fosters the `<code>` out of the
// table), so the cell's words lose the inline code a monospace span in it would have had.

test("a monospace table cell isn't wrapped in <code> outside it", () => {
  const out = normalizePastedHTML(`<table><tr><td style="font-family:Courier New">x</td><td>y</td></tr></table>`, document);
  expect(out).not.toMatch(/<code><td/);
});

test("a monospace table cell pastes as inline code", () => {
  // a table cell set in a monospace font pastes as inline code, as a monospace span does
  const extension = union(basicSetup(), table());
  const { doc, p } = tagged(extension);
  const ed = setup(extension, doc(p("<a>")));
  const html = `<table><tr><td style="font-family:Courier New">x</td><td>y</td></tr></table>`;
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
  });
  ed.view.dom.dispatchEvent(event);
  expect(ed.doc()).toContain('code("x")');
  ed.destroy();
});

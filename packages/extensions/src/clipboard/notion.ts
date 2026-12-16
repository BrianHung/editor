import { isDOMElement } from "@editor-components/core";
import { checkboxInput } from "../utils/task";
import {
  type NotionBlock,
  type NotionBlockContext,
  type PastedBlockParser,
  type PastedInlineParser,
  type PasteSourceParsers,
  type PasteSourceReader,
  parsersOf,
} from "./pasted-blocks";
/**
 * Notion. Its HTML is its Markdown export as HTML: a to-do is an item that starts `[x]`, a callout is
 * the text `<aside>`, and colors and toggles aren't in it. The blocks themselves are on the clipboard
 * too, as JSON (`text/_notion-blocks-v3-production`), and are read first when they are there.
 */

/** The clipboard type Notion puts its blocks on. */
export const NOTION_BLOCKS = "text/_notion-blocks-v3-production";

/** Whether HTML came from Notion: it ends with a `<!-- notionvc: … -->` comment. */
function isNotion(doc: Document): boolean {
  const walker = doc.createTreeWalker(doc.body, 128 /* NodeFilter.SHOW_COMMENT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (/^\s*notionvc:/.test(node.nodeValue ?? "")) return true;
  return false;
}

// By node type, as `instanceof` can't tell for a node from another window (the editor's, in an iframe).
const isText = (node: Node): node is Text => node.nodeType === 3;

/** The first text in an element, outside nested lists. */
function firstText(el: Element): Text | null {
  for (const child of el.childNodes) {
    if (isText(child)) {
      if (child.textContent?.trim()) return child;
      continue;
    }
    if (isDOMElement(child) && !/^(UL|OL)$/.test(child.tagName)) {
      const text = firstText(child);
      if (text) return text;
    }
  }
  return null;
}

/** Notion's HTML as its blocks mean it: `[x]` items as to-dos, and the `<aside>` text as a callout. */
export function cleanNotionHTML(doc: Document) {
  if (!isNotion(doc)) return;
  for (const li of doc.body.querySelectorAll("li")) {
    const text = firstText(li);
    const match = text && /^\s*\[( |x)\]\s*/i.exec(text.data);
    if (!text || !match) continue;
    text.data = text.data.slice(match[0].length);
    text.before(checkboxInput(doc, match[1] !== " "));
  }
  for (const start of [...doc.body.querySelectorAll(":scope > p")]) {
    if (!start.isConnected || !/^<aside>/.test(start.textContent ?? "")) continue;
    const body: Element[] = [];
    let end = start.nextElementSibling;
    while (end && end.textContent?.trim() !== "</aside>") {
      body.push(end);
      end = end.nextElementSibling;
    }
    if (!end) continue;
    const icon = (start.textContent ?? "").slice("<aside>".length).trim();
    const aside = doc.createElement("aside");
    aside.setAttribute("data-node", "callout");
    if (icon && [...icon].length <= 2) aside.setAttribute("data-icon", icon);
    const content = doc.createElement("div");
    content.setAttribute("data-slot", "callout-body");
    content.append(...body);
    aside.append(content);
    start.replaceWith(aside);
    end.remove();
  }
}

type RichText = [string, ([string] | [string, unknown])[]?][];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** `value` as a block, from Notion's JSON as it is on the clipboard, or null when it isn't one. */
function notionBlock(id: string, value: unknown): NotionBlock | null {
  if (!isObject(value) || typeof value.type !== "string") return null;
  const { type, properties, format, content } = value;
  return {
    id,
    type,
    properties: isObject(properties) ? properties : undefined,
    format: isObject(format) ? format : undefined,
    content: Array.isArray(content) ? content.filter((child) => typeof child === "string") : undefined,
  };
}

/** A Notion color as ours: `"red"` is a text color and `"red_background"` a background, both by name. */
function colorAttrs(color: unknown): Record<string, string> {
  if (typeof color !== "string" || color === "default") return {};
  const background = /^(.+)_background$/.exec(color)?.[1];
  return background ? { "data-background": background } : /^[a-z]+$/.test(color) ? { "data-color": color } : {};
}

/** A block's rich-text property, `title` or `caption`: its runs of text, leaving out what isn't one. */
function richText(block: NotionBlock, key: string): RichText {
  const value = block.properties?.[key];
  if (!Array.isArray(value)) return [];
  return value.flatMap((run): RichText => {
    if (!Array.isArray(run) || typeof run[0] !== "string") return [];
    const annotations: unknown[] = Array.isArray(run[1]) ? run[1] : [];
    return [[run[0], annotations.filter((note): note is [string] | [string, unknown] => Array.isArray(note) && typeof note[0] === "string")]];
  });
}

/** Only links that are web addresses, mail or phone. */
const safeURL = (url: unknown): url is string => typeof url === "string" && /^(https?:|mailto:|tel:)/i.test(url);

/** The marks Notion's annotations stand for, as HTML any schema reads. */
const markTags: Record<string, string> = { b: "strong", i: "em", _: "u", s: "s", c: "code" };

/** Notion's annotations that stand for a node, whose run's text is only a placeholder: an equation, a date, a person, a page. */
const placeholders = new Set(["e", "d", "u", "p"]);

/**
 * A placeholder's text where no `pastedInlineParsers` reader takes it: an equation's TeX, a date's first
 * day; a person or a page is left out, as its name isn't on the clipboard.
 */
function placeholderText(kind: string, arg: unknown, text: string): string {
  if (kind === "e" && typeof arg === "string") return arg;
  if (kind === "d" && isObject(arg) && typeof arg.start_date === "string") return arg.start_date;
  return kind === "u" || kind === "p" ? "" : text;
}

/** Blocks every schema reads as plain HTML, used where no extension's `pastedBlockParsers` reader takes the kind. */
const plainBlocks: readonly PastedBlockParser<"notion">[] = [
  ...(["header", "sub_header", "sub_sub_header"] as const).map(
    (type, level): PastedBlockParser<"notion"> => ({
      source: "notion",
      type,
      toHTML: (b: NotionBlock, ctx: NotionBlockContext) => [ctx.el(`h${level + 1}`, {}, ...ctx.words(b)), ...ctx.children(b)],
    }),
  ),
  {
    source: "notion",
    type: "bulleted_list",
    list: (ctx) => ctx.el("ul"),
    toHTML: (b, ctx) => [ctx.el("li", {}, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))],
  },
  {
    source: "notion",
    type: "numbered_list",
    list: (ctx) => ctx.el("ol"),
    toHTML: (b, ctx) => [ctx.el("li", {}, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))],
  },
  { source: "notion", type: "quote", toHTML: (b, ctx) => [ctx.el("blockquote", {}, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))] },
  { source: "notion", type: "divider", toHTML: (_, ctx) => [ctx.el("hr")] },
  {
    source: "notion",
    type: "image",
    toHTML(b, ctx) {
      const src = ctx.text(b, "source");
      if (!safeURL(src)) return [];
      const alt = ctx.text(b, "alt_text");
      const caption = ctx.rich(b, "caption");
      return [ctx.el("figure", {}, ctx.el("img", { src, ...(alt && { alt }) }), ...(caption.length ? [ctx.el("figcaption", {}, ...caption)] : []))];
    },
  },
  ...["bookmark", "embed", "video", "file", "pdf"].map(
    (type): PastedBlockParser<"notion"> => ({
      source: "notion",
      type,
      toHTML(b, ctx) {
        const src = ctx.text(b, "link") || ctx.text(b, "source");
        const title = ctx.rich(b, "title");
        return safeURL(src) ? [ctx.el("p", {}, ctx.el("a", { href: src }, ...(title.length ? title : [src])))] : [];
      },
    }),
  ),
  ...["column_list", "column"].map((type): PastedBlockParser<"notion"> => ({ source: "notion", type, toHTML: (b, ctx) => ctx.children(b) })),
  ...["page", "alias", "table_row"].map((type): PastedBlockParser<"notion"> => ({ source: "notion", type, toHTML: () => [] })),
];

/** The first reader of each kind, highest priority first. */
function byKind<R>(readers: readonly R[], kind: (reader: R) => string): Map<string, R> {
  const map = new Map<string, R>();
  for (const reader of readers) if (!map.has(kind(reader))) map.set(kind(reader), reader);
  return map;
}

/** Notion's blocks from one clipboard, written as HTML through the readers. */
class NotionReader implements NotionBlockContext {
  private readonly readers: Map<string, PastedBlockParser<"notion">>;
  private readonly inlines: Map<string, PastedInlineParser<"notion">>;
  // The blocks written out, each once: the JSON is untrusted, and a block listed under itself, or
  // many times over at each level, would never end.
  private readonly written = new Set<NotionBlock>();

  constructor(
    private readonly doc: Document,
    private readonly all: ReadonlyMap<string, NotionBlock>,
    blocks: readonly PastedBlockParser<"notion">[],
    inlines: readonly PastedInlineParser<"notion">[],
  ) {
    this.readers = byKind([...blocks, tableReader(all), ...plainBlocks], (reader) => reader.type);
    this.inlines = byKind(inlines, (reader) => reader.annotation);
  }

  el(tag: string, attrs: Record<string, string> = {}, ...children: (Node | string)[]): HTMLElement {
    const node = this.doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  }

  text(block: NotionBlock, key: string): string {
    return richText(block, key)
      .map(([text]) => text)
      .join("");
  }

  rich(block: NotionBlock, key: string): Node[] {
    return richText(block, key).map(([text, annotations = []]) => this.run(text, annotations));
  }

  words(block: NotionBlock): Node[] {
    const attrs = colorAttrs(block.format?.block_color);
    const title = this.rich(block, "title");
    return Object.keys(attrs).length ? [this.el("span", attrs, ...title)] : title;
  }

  children(block: NotionBlock): Node[] {
    return this.blocks(block.content ?? []);
  }

  /** One run of rich text: a placeholder read as its node, then wrapped in its marks, link and color. */
  private run(text: string, annotations: readonly ([string] | [string, unknown])[]): Node {
    let node: Node = this.doc.createTextNode(text);
    for (const [kind, arg] of annotations) {
      const reader = this.inlines.get(kind);
      if (reader || placeholders.has(kind)) node = reader?.toHTML(arg, this) ?? this.doc.createTextNode(placeholderText(kind, arg, text));
    }
    for (const [kind, arg] of annotations) {
      const tag = markTags[kind];
      if (tag) node = this.el(tag, {}, node);
      else if (kind === "a" && safeURL(arg)) node = this.el("a", { href: arg }, node);
      else if (kind === "h") {
        const attrs = colorAttrs(arg);
        if (Object.keys(attrs).length) node = this.el("span", attrs, node);
      }
    }
    return node;
  }

  /** Blocks in order, a run of one kind of list item as one list. */
  blocks(ids: readonly string[]): Node[] {
    const out: Node[] = [];
    // The list being added to, and the kind of its items.
    let list: HTMLElement | null = null;
    let listKind: string | null = null;
    for (const id of ids) {
      const b = this.all.get(id);
      if (!b || this.written.has(b)) continue;
      this.written.add(b);
      const reader = this.readers.get(b.type);
      if (!reader?.list) {
        list = listKind = null;
        out.push(...(reader ? reader.toHTML(b, this) : this.paragraph(b)));
        continue;
      }
      if (!list || listKind !== b.type) {
        list = reader.list(this);
        listKind = b.type;
        out.push(list);
      }
      list.append(...reader.toHTML(b, this));
    }
    return out;
  }

  /** Text, and any kind no reader takes: its words as a paragraph, then what is under it. */
  private paragraph(b: NotionBlock): Node[] {
    const text = this.words(b);
    return [...(text.length ? [this.el("p", {}, ...text)] : b.type === "text" ? [this.el("p")] : []), ...this.children(b)];
  }
}

/** A table: its rows are blocks of their own, their cells properties by column. */
const tableReader = (all: ReadonlyMap<string, NotionBlock>): PastedBlockParser<"notion"> => ({
  source: "notion",
  type: "table",
  toHTML(b, ctx) {
    const order = b.format?.table_block_column_order;
    const columns: unknown[] = Array.isArray(order) ? order : [];
    const headerRow = !!b.format?.table_block_column_header;
    const headerColumn = !!b.format?.table_block_row_header;
    const rows = (b.content ?? []).flatMap((id) => {
      const row = all.get(id);
      return row?.type === "table_row" ? [row] : [];
    });
    const cell = (row: NotionBlock, r: number, column: unknown, c: number) =>
      ctx.el((headerRow && r === 0) || (headerColumn && c === 0) ? "th" : "td", {}, ...(typeof column === "string" ? ctx.rich(row, column) : []));
    return [ctx.el("table", {}, ctx.el("tbody", {}, ...rows.map((row, r) => ctx.el("tr", {}, ...columns.map((column, c) => cell(row, r, column, c))))))];
  },
});

/** Every block on the clipboard by id, and the ids of the top ones, or null when there are none. */
function parseNotionBlocks(json: string): { all: Map<string, NotionBlock>; top: string[] } | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  const entries = isObject(data) && Array.isArray(data.blocks) ? data.blocks.filter(isObject) : [];
  if (!entries.length) return null;
  const all = new Map<string, NotionBlock>();
  for (const { blockSubtree } of entries) {
    if (!isObject(blockSubtree) || !isObject(blockSubtree.block)) continue;
    for (const [id, entry] of Object.entries(blockSubtree.block)) {
      const block = isObject(entry) && notionBlock(id, entry.value);
      if (block) all.set(id, block);
    }
  }
  return { all, top: entries.flatMap(({ blockId }) => (typeof blockId === "string" ? [blockId] : [])) };
}

/**
 * Notion's blocks as HTML in this editor's own markup, each kind through its parser (`pastedBlockParsers`,
 * `pastedInlineParsers`), so each becomes ours as far as the schema has it.
 */
export function notionBlocksToHTML(
  json: string,
  doc: Document,
  { blocks, inlines }: PasteSourceParsers<"notion"> = { blocks: [], inlines: [] },
): string | null {
  const parsed = parseNotionBlocks(json);
  if (!parsed) return null;
  const reader = new NotionReader(doc, parsed.all, blocks, inlines);
  return reader.el("div", {}, ...reader.blocks(parsed.top)).innerHTML;
}

/** Notion's clipboard JSON, which it puts beside its HTML: `defineClipboard`'s first source. */
export const notionPasteSource: PasteSourceReader<"notion"> = {
  source: "notion",
  type: NOTION_BLOCKS,
  toHTML: (json, doc, state) => notionBlocksToHTML(json, doc, parsersOf(state, "notion")),
};

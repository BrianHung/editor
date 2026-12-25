import type { PastedBlock, PastedBlockContext } from "@editor-components/extensions/clipboard";
import { type PastedBlockParser, type PastedInlineParser, type PasteSourceParsers, type PasteSourceReader, parsersOf } from "../pasted-blocks";

/** A block of the block-JSON clipboard format, read as untrusted: what isn't as the format writes it is left out. */
export interface JSONBlock extends PastedBlock {
  properties?: Record<string, unknown> | undefined;
  format?: Record<string, unknown> | undefined;
  /** The ids of the blocks under it. */
  content?: string[] | undefined;
}

/** What a parser of JSON blocks writes with: rich-text properties too. */
export interface JSONBlockContext extends PastedBlockContext<JSONBlock> {
  /** A rich-text property (`"title"`, `"caption"`) as inline nodes: marks, links, colors and what `clipboard.inlineParser` reads. */
  rich(block: JSONBlock, key: string): Node[];
  /** A rich-text property as plain text: a code block's language, an image's source. */
  text(block: JSONBlock, key: string): string;
  /** The block's title, in its block color when it has one. */
  words(block: JSONBlock): Node[];
}

declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    /** Blocks as JSON beside the HTML, keyed by id, each with its `properties`, `format` and `content`. */
    "block-json": { block: JSONBlock; context: JSONBlockContext };
  }
}

/*
 * Each kind of Notion's block as the HTML this editor writes for its node (`data-node="callout"`, a
 * to-do's `role="checkbox"`, `data-node="math-block"`), which that node's own parse rules read. A
 * schema without the node reads the words in it, so a kind needs no parser per extension.
 */

/** Only links that are web addresses, mail or phone. */
const safeURL = (url: unknown): url is string => typeof url === "string" && /^(https?:|mailto:|tel:)/i.test(url);

/** The block JSON's names for code languages as ids: `"Plain Text"` is none, `"Objective C"` is `objective-c`. */
const language = (name: string) => {
  const id = name.trim().toLowerCase();
  return id === "plain text" ? "" : id.replace(/\s+/g, "-");
};

/** An item of a list: its words as its line, then the blocks under it. */
const item =
  (attrs: Record<string, string> = {}): PastedBlockParser<"block-json">["toHTML"] =>
  (b, ctx) => [ctx.el("li", attrs, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))];

/** The block kinds the block JSON holds, after any `clipboard.blockParser` of an app's own. */
const blockKinds: readonly PastedBlockParser<"block-json">[] = [
  ...(["header", "sub_header", "sub_sub_header"] as const).map(
    (type, level): PastedBlockParser<"block-json"> => ({
      source: "block-json",
      type,
      toHTML: (b, ctx) => [ctx.el(`h${level + 1}`, {}, ...ctx.words(b)), ...ctx.children(b)],
    }),
  ),
  { source: "block-json", type: "bulleted_list", list: (ctx) => ctx.el("ul"), toHTML: item() },
  { source: "block-json", type: "numbered_list", list: (ctx) => ctx.el("ol"), toHTML: item() },
  // A to-do holds the blocks under it, in a flat list; a to-do block has them follow it.
  {
    source: "block-json",
    type: "to_do",
    list: (ctx) => ctx.el("ul"),
    toHTML: (b, ctx) => item({ role: "checkbox", "aria-checked": String(ctx.text(b, "checked") === "Yes") })(b, ctx),
  },
  // Its title the summary, the blocks under it folded.
  { source: "block-json", type: "toggle", list: (ctx) => ctx.el("ul", { "data-node": "toggle-list" }), toHTML: item() },
  { source: "block-json", type: "quote", toHTML: (b, ctx) => [ctx.el("blockquote", {}, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))] },
  {
    source: "block-json",
    type: "callout",
    toHTML(b, ctx) {
      // Its emoji, not an uploaded icon, and its color, a background or not, by name.
      const icon = b.format?.page_icon;
      const attrs: Record<string, string> = { "data-node": "callout" };
      if (typeof icon === "string" && !/^(https?:|\/)/.test(icon)) attrs["data-icon"] = icon;
      const color = /^([a-z]+)(_background)?$/.exec(String(b.format?.block_color ?? ""))?.[1];
      if (color && color !== "default") attrs["data-color"] = color;
      // Notion keeps a callout's words in blocks under it, and its own title empty.
      const text = ctx.rich(b, "title");
      const body = ctx.children(b);
      const words = text.length || !body.length ? [ctx.el("p", {}, ...text)] : [];
      return [ctx.el("aside", attrs, ctx.el("div", { "data-slot": "callout-body" }, ...words, ...body))];
    },
  },
  {
    source: "block-json",
    type: "code",
    toHTML(b, ctx) {
      const id = language(ctx.text(b, "language"));
      return [ctx.el("pre", id ? { "data-language": id } : {}, ctx.el("code", {}, ctx.text(b, "title")))];
    },
  },
  { source: "block-json", type: "equation", toHTML: (b, ctx) => [ctx.el("div", { "data-node": "math-block" }, ctx.text(b, "title"))] },
  { source: "block-json", type: "divider", toHTML: (_, ctx) => [ctx.el("hr")] },
  {
    source: "block-json",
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
    (type): PastedBlockParser<"block-json"> => ({
      source: "block-json",
      type,
      toHTML(b, ctx) {
        const src = ctx.text(b, "link") || ctx.text(b, "source");
        const title = ctx.rich(b, "title");
        return safeURL(src) ? [ctx.el("p", {}, ctx.el("a", { href: src }, ...(title.length ? title : [src])))] : [];
      },
    }),
  ),
  ...["column_list", "column"].map((type): PastedBlockParser<"block-json"> => ({ source: "block-json", type, toHTML: (b, ctx) => ctx.children(b) })),
  ...["page", "alias", "table_row"].map((type): PastedBlockParser<"block-json"> => ({ source: "block-json", type, toHTML: () => [] })),
];

/** The inline placeholders the block JSON holds: an equation, and a date, a day or a range, reading as its first day. */
const inlineKinds: readonly PastedInlineParser<"block-json">[] = [
  {
    source: "block-json",
    annotation: "e",
    toHTML: (tex, ctx) => (typeof tex === "string" ? ctx.el("span", { "data-node": "math-inline" }, tex) : null),
  },
  {
    source: "block-json",
    annotation: "d",
    toHTML(arg, ctx) {
      if (!isObject(arg) || typeof arg.start_date !== "string") return null;
      const start = arg.start_date;
      const end = typeof arg.end_date === "string" && arg.end_date !== start ? arg.end_date : null;
      const attrs = { "data-node": "mention", "data-kind": "date", "data-id": end ? `${start}/${end}` : start, "data-date": start };
      return ctx.el("span", { ...attrs, ...(end && { "data-end": end }), "data-label": start }, start);
    },
  },
];

type RichText = [string, ([string] | [string, unknown])[]?][];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** `value` as a block, from the block JSON as it is on the clipboard, or null when it isn't one. */
function jsonBlock(id: string, value: unknown): JSONBlock | null {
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

/** A block JSON color as ours: `"red"` is a text color and `"red_background"` a background, both by name. */
function colorAttrs(color: unknown): Record<string, string> {
  if (typeof color !== "string" || color === "default") return {};
  const background = /^(.+)_background$/.exec(color)?.[1];
  return background ? { "data-background": background } : /^[a-z]+$/.test(color) ? { "data-color": color } : {};
}

/** A block's rich-text property, `title` or `caption`: its runs of text, leaving out what isn't one. */
function richText(block: JSONBlock, key: string): RichText {
  const value = block.properties?.[key];
  if (!Array.isArray(value)) return [];
  return value.flatMap((run): RichText => {
    if (!Array.isArray(run) || typeof run[0] !== "string") return [];
    const annotations: unknown[] = Array.isArray(run[1]) ? run[1] : [];
    return [[run[0], annotations.filter((note): note is [string] | [string, unknown] => Array.isArray(note) && typeof note[0] === "string")]];
  });
}

/** The marks the block JSON's annotations stand for, as HTML any schema reads. */
const markTags: Record<string, string> = { b: "strong", i: "em", _: "u", s: "s", c: "code" };

/** The block JSON's annotations that stand for a node, whose run's text is only a placeholder: an equation, a date, a person, a page. */
const placeholders = new Set(["e", "d", "u", "p"]);

/**
 * A placeholder's text where no parser takes it: an equation's TeX, a date's first day; a person or
 * a page is left out, as its name isn't on the clipboard.
 */
function placeholderText(kind: string, arg: unknown, text: string): string {
  if (kind === "e" && typeof arg === "string") return arg;
  if (kind === "d" && isObject(arg) && typeof arg.start_date === "string") return arg.start_date;
  return kind === "u" || kind === "p" ? "" : text;
}

/** The first reader of each kind, highest priority first. */
function byKind<R>(readers: readonly R[], kind: (reader: R) => string): Map<string, R> {
  const map = new Map<string, R>();
  for (const reader of readers) if (!map.has(kind(reader))) map.set(kind(reader), reader);
  return map;
}

/** The block JSON's blocks from one clipboard, written as HTML through the readers. */
class BlockJSONReader implements JSONBlockContext {
  private readonly readers: Map<string, PastedBlockParser<"block-json">>;
  private readonly inlines: Map<string, PastedInlineParser<"block-json">>;
  // The blocks written out, each once: the JSON is untrusted, and a block listed under itself, or
  // many times over at each level, would never end.
  private readonly written = new Set<JSONBlock>();

  constructor(
    private readonly doc: Document,
    private readonly all: ReadonlyMap<string, JSONBlock>,
    blocks: readonly PastedBlockParser<"block-json">[],
    inlines: readonly PastedInlineParser<"block-json">[],
  ) {
    this.readers = byKind([...blocks, tableReader(all), ...blockKinds], (reader) => reader.type);
    this.inlines = byKind([...inlines, ...inlineKinds], (reader) => reader.annotation);
  }

  el(tag: string, attrs: Record<string, string> = {}, ...children: (Node | string)[]): HTMLElement {
    const node = this.doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  }

  text(block: JSONBlock, key: string): string {
    return richText(block, key)
      .map(([text]) => text)
      .join("");
  }

  rich(block: JSONBlock, key: string): Node[] {
    return richText(block, key).map(([text, annotations = []]) => this.run(text, annotations));
  }

  words(block: JSONBlock): Node[] {
    const attrs = colorAttrs(block.format?.block_color);
    const title = this.rich(block, "title");
    return Object.keys(attrs).length ? [this.el("span", attrs, ...title)] : title;
  }

  children(block: JSONBlock): Node[] {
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
  private paragraph(b: JSONBlock): Node[] {
    const text = this.words(b);
    return [...(text.length ? [this.el("p", {}, ...text)] : b.type === "text" ? [this.el("p")] : []), ...this.children(b)];
  }
}

/** A table: its rows are blocks of their own, their cells properties by column. */
const tableReader = (all: ReadonlyMap<string, JSONBlock>): PastedBlockParser<"block-json"> => ({
  source: "block-json",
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
    const cell = (row: JSONBlock, r: number, column: unknown, c: number) =>
      ctx.el((headerRow && r === 0) || (headerColumn && c === 0) ? "th" : "td", {}, ...(typeof column === "string" ? ctx.rich(row, column) : []));
    return [ctx.el("table", {}, ctx.el("tbody", {}, ...rows.map((row, r) => ctx.el("tr", {}, ...columns.map((column, c) => cell(row, r, column, c))))))];
  },
});

/** Every block on the clipboard by id, and the ids of the top ones, or null when there are none. */
function parseBlockJSON(json: string): { all: Map<string, JSONBlock>; top: string[] } | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    // Not JSON: another app's text in the same format slot.
    return null;
  }
  const entries = isObject(data) && Array.isArray(data.blocks) ? data.blocks.filter(isObject) : [];
  if (!entries.length) return null;
  const all = new Map<string, JSONBlock>();
  for (const { blockSubtree } of entries) {
    if (!isObject(blockSubtree) || !isObject(blockSubtree.block)) continue;
    for (const [id, entry] of Object.entries(blockSubtree.block)) {
      const block = isObject(entry) && jsonBlock(id, entry.value);
      if (block) all.set(id, block);
    }
  }
  return { all, top: entries.flatMap(({ blockId }) => (typeof blockId === "string" ? [blockId] : [])) };
}

/**
 * @internal Blocks of the block-JSON format as HTML in this editor's own markup, each kind through its parser (`clipboard.blockParser`,
 * `clipboard.inlineParser`), so each becomes ours as far as the schema has it.
 */
export function blockJSONToHTML(
  json: string,
  doc: Document,
  { blocks, inlines }: PasteSourceParsers<"block-json"> = { blocks: [], inlines: [] },
): string | null {
  const parsed = parseBlockJSON(json);
  if (!parsed) return null;
  const reader = new BlockJSONReader(doc, parsed.all, blocks, inlines);
  return reader.el("div", {}, ...reader.blocks(parsed.top)).innerHTML;
}

/**
 * The block-JSON clipboard format: blocks keyed by id, each with its `properties`, `format` and
 * `content`, beside the HTML. A paste reads it before the HTML when it is registered:
 * `clipboard.sourceReader.of(blockJSON)`. A kind is read another way with
 * `clipboard.blockParser.of({ source: "block-json", … })`.
 */
export const blockJSON: PasteSourceReader<"block-json"> = {
  source: "block-json",
  type: "text/_notion-blocks-v3-production",
  toHTML: (json, doc, state) => blockJSONToHTML(json, doc, parsersOf(state, "block-json")),
};

import { isDOMElement } from "@editor-components/core";
/**
 * Notion. Its HTML is its Markdown export as HTML: a to-do is an item that starts `[x]`, a callout is
 * the text `<aside>`, and colors and toggles aren't in it. The blocks themselves are on the clipboard
 * too, as JSON (`text/_notion-blocks-v3-production`), and are read first when they are there.
 */

/** The clipboard type Notion puts its blocks on. */
export const NOTION_BLOCKS = "text/_notion-blocks-v3-production";

/** Whether HTML came from Notion: it ends with a `<!-- notionvc: … -->` comment. */
export function isNotion(doc: Document): boolean {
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
    const box = doc.createElement("input");
    box.type = "checkbox";
    if (match[1] !== " ") box.setAttribute("checked", "");
    text.before(box);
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

interface NotionBlock {
  id: string;
  type: string;
  properties?: Record<string, unknown>;
  format?: Record<string, unknown>;
  content?: string[];
}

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

/** A block's rich-text property as plain text: a code block's language, an image's source. */
const plainText = (block: NotionBlock, key: string) =>
  richText(block, key)
    .map(([text]) => text)
    .join("");

/** Only links that are web addresses, mail or phone. */
const safeURL = (url: unknown): url is string => typeof url === "string" && /^(https?:|mailto:|tel:)/i.test(url);

/** Notion's names for code languages, as ids (`"Plain Text"` is none). */
const language = (name: unknown) => {
  const id = typeof name === "string" ? name.trim().toLowerCase() : "";
  return id === "plain text" ? "" : id.replace(/\s+/g, "-");
};

/**
 * Notion's blocks as HTML in this editor's own markup, so each becomes ours as far as the schema has
 * it. With flat lists (`lists: "flat"`), a to-do holds the blocks under it, as in Notion.
 */
export function notionBlocksToHTML(json: string, doc: Document, { lists = "nested" }: { lists?: "nested" | "flat" } = {}): string | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  // Read as untrusted: whatever isn't a block as Notion writes one is left out.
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

  const el = (tag: string, attrs: Record<string, string> = {}, ...children: (Node | string)[]) => {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  };

  /** A date as a date mention, which reads as the date where the schema has no mentions. */
  const date = ({ start_date: start, end_date: end }: Record<string, unknown>) => {
    if (typeof start !== "string") return null;
    const range = typeof end === "string" && end !== start ? end : null;
    const attrs = { "data-node": "mention", "data-kind": "date", "data-id": range ? `${start}/${range}` : start, "data-date": start };
    return el("span", { ...attrs, ...(range && { "data-end": range }), "data-label": start }, start);
  };

  /** Rich text as inline nodes: marks, links, colors, inline equations and dates. */
  const inline = (value: RichText): Node[] =>
    value.map(([text, annotations = []]) => {
      let node: Node = doc.createTextNode(text);
      for (const [kind, arg] of annotations) {
        if (kind === "e" && typeof arg === "string") node = el("span", { "data-node": "math_inline", "data-latex": arg }, arg);
        else if (kind === "d" && isObject(arg)) node = date(arg) ?? doc.createTextNode(text);
        // A mention of a person or a page is a placeholder character; its name isn't on the clipboard.
        else if (kind === "u" || kind === "p") node = doc.createTextNode("");
      }
      for (const [kind, arg] of annotations) {
        const tag = { b: "strong", i: "em", _: "u", s: "s", c: "code" }[kind];
        if (tag) node = el(tag, {}, node);
        else if (kind === "a" && safeURL(arg)) node = el("a", { href: arg }, node);
        else if (kind === "h") {
          const attrs = colorAttrs(arg);
          if (Object.keys(attrs).length) node = el("span", attrs, node);
        }
      }
      return node;
    });

  const title = (block: NotionBlock) => inline(richText(block, "title"));
  /** A block's words, in its block color when it has one. */
  const words = (block: NotionBlock): Node[] => {
    const attrs = colorAttrs(block.format?.block_color);
    return Object.keys(attrs).length ? [el("span", attrs, ...title(block))] : title(block);
  };
  // The blocks being written out, so one listed under itself (the JSON is untrusted) is left out there.
  const open = new Set<NotionBlock>();
  const children = (block: NotionBlock) => {
    if (open.has(block)) return [];
    open.add(block);
    const out = blocks(block.content ?? []);
    open.delete(block);
    return out;
  };

  /** One block's nodes, none for one with nothing to show. */
  const block = (b: NotionBlock): Node[] => {
    switch (b.type) {
      case "header":
        return [el("h1", {}, ...words(b)), ...children(b)];
      case "sub_header":
        return [el("h2", {}, ...words(b)), ...children(b)];
      case "sub_sub_header":
        return [el("h3", {}, ...words(b)), ...children(b)];
      case "to_do": {
        const checked = plainText(b, "checked") === "Yes";
        // A flat list's to-do holds what is under it; a to-do block is one line, followed by it.
        if (lists === "flat") {
          const attrs: Record<string, string> = checked ? { "data-list-kind": "task", "data-list-checked": "" } : { "data-list-kind": "task" };
          return [el("ul", {}, el("li", attrs, el("p", {}, ...words(b)), ...children(b)))];
        }
        return [
          el("div", { "data-node": "checklist_item", "data-checked": String(checked) }, el("div", { "data-slot": "checklist-text" }, ...words(b))),
          ...children(b),
        ];
      }
      case "quote":
        return [el("blockquote", {}, el("p", {}, ...words(b)), ...children(b))];
      case "callout": {
        const icon = b.format?.page_icon;
        const attrs: Record<string, string> = { "data-node": "callout" };
        if (typeof icon === "string" && !/^(https?:|\/)/.test(icon)) attrs["data-icon"] = icon;
        const color = /^([a-z]+)(_background)?$/.exec(String(b.format?.block_color ?? ""))?.[1];
        if (color && color !== "default") attrs["data-color"] = color;
        // Notion keeps a callout's words in blocks under it, and its own title empty.
        const text = title(b);
        const body = children(b);
        return [el("aside", attrs, el("div", { "data-slot": "callout-body" }, ...(text.length || !body.length ? [el("p", {}, ...text)] : []), ...body))];
      }
      case "code": {
        const lang = language(plainText(b, "language"));
        const text = plainText(b, "title");
        return [el("pre", lang ? { "data-language": lang } : {}, el("code", {}, text))];
      }
      case "divider":
        return [el("hr")];
      case "equation": {
        const latex = plainText(b, "title");
        return [el("div", { "data-node": "math_block", "data-latex": latex }, latex)];
      }
      case "image": {
        const src = plainText(b, "source");
        if (!safeURL(src)) return [];
        const alt = plainText(b, "alt_text");
        const caption = inline(richText(b, "caption"));
        return [el("figure", {}, el("img", { src, ...(alt ? { alt } : {}) }), ...(caption.length ? [el("figcaption", {}, ...caption)] : []))];
      }
      case "bookmark":
      case "embed":
      case "video":
      case "file":
      case "pdf": {
        const src = plainText(b, "link") || plainText(b, "source");
        return safeURL(src) ? [el("p", {}, el("a", { href: src }, ...(title(b).length ? title(b) : [src])))] : [];
      }
      case "table": {
        const order = b.format?.table_block_column_order;
        const columns: string[] = Array.isArray(order) ? order : [];
        const headerRow = !!b.format?.table_block_column_header;
        const headerColumn = !!b.format?.table_block_row_header;
        const rows = (b.content ?? []).flatMap((id) => {
          const row = all.get(id);
          return row?.type === "table_row" ? [row] : [];
        });
        return [
          el(
            "table",
            {},
            el(
              "tbody",
              {},
              ...rows.map((row, r) =>
                el(
                  "tr",
                  {},
                  ...columns.map((column, c) => el((headerRow && r === 0) || (headerColumn && c === 0) ? "th" : "td", {}, ...inline(richText(row, column)))),
                ),
              ),
            ),
          ),
        ];
      }
      case "column_list":
      case "column":
        return children(b);
      case "page":
      case "alias":
      case "table_row":
        return [];
      default: {
        // Text, and any kind this doesn't know: its words as a paragraph, then what is under it.
        const text = words(b);
        return [...(text.length ? [el("p", {}, ...text)] : b.type === "text" ? [el("p")] : []), ...children(b)];
      }
    }
  };

  /** Blocks in order, with runs of list items and toggles as one list. */
  const blocks = (ids: string[]): Node[] => {
    const out: Node[] = [];
    // The list being added to, and its kind.
    let list: HTMLElement | null = null;
    let listKind: string | null = null;
    for (const id of ids) {
      const b = all.get(id);
      if (!b) continue;
      const kind = { bulleted_list: "ul", numbered_list: "ol", toggle: "toggle" }[b.type];
      if (!kind) {
        list = listKind = null;
        out.push(...block(b));
        continue;
      }
      if (!list || listKind !== kind) {
        list = kind === "toggle" ? el("ul", { "data-node": "toggle_list" }) : el(kind);
        listKind = kind;
        out.push(list);
      }
      list.append(el("li", {}, el("p", {}, ...words(b)), ...children(b)));
    }
    return out;
  };

  const top = entries.flatMap(({ blockId }) => (typeof blockId === "string" ? [blockId] : []));
  const body = el("div", {}, ...blocks(top));
  return body.innerHTML;
}

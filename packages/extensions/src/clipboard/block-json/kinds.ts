import type { PastedBlockParser, PastedInlineParser } from "../pasted-blocks";

/*
 * Each kind of Notion's block as the HTML this editor writes for its node (`data-node="callout"`, a
 * to-do's `role="checkbox"`, `data-node="math_block"`), which that node's own parse rules read. A
 * schema without the node reads the words in it, so a kind needs no parser per extension.
 */

/** Only links that are web addresses, mail or phone. */
export const safeURL = (url: unknown): url is string => typeof url === "string" && /^(https?:|mailto:|tel:)/i.test(url);

/** Notion's names for code languages as ids: `"Plain Text"` is none, `"Objective C"` is `objective-c`. */
const language = (name: string) => {
  const id = name.trim().toLowerCase();
  return id === "plain text" ? "" : id.replace(/\s+/g, "-");
};

/** An item of a list: its words as its line, then the blocks under it. */
const item =
  (attrs: Record<string, string> = {}): PastedBlockParser<"blockJSON">["toHTML"] =>
  (b, ctx) => [ctx.el("li", attrs, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))];

/** The kinds Notion's paste reads, after any `clipboard.blockParsers` of an app's own. */
export const blockKinds: readonly PastedBlockParser<"blockJSON">[] = [
  ...(["header", "sub_header", "sub_sub_header"] as const).map(
    (type, level): PastedBlockParser<"blockJSON"> => ({
      source: "blockJSON",
      type,
      toHTML: (b, ctx) => [ctx.el(`h${level + 1}`, {}, ...ctx.words(b)), ...ctx.children(b)],
    }),
  ),
  { source: "blockJSON", type: "bulleted_list", list: (ctx) => ctx.el("ul"), toHTML: item() },
  { source: "blockJSON", type: "numbered_list", list: (ctx) => ctx.el("ol"), toHTML: item() },
  // A to-do holds the blocks under it, in a flat list; a to-do block has them follow it.
  {
    source: "blockJSON",
    type: "to_do",
    list: (ctx) => ctx.el("ul"),
    toHTML: (b, ctx) => item({ role: "checkbox", "aria-checked": String(ctx.text(b, "checked") === "Yes") })(b, ctx),
  },
  // Its title the summary, the blocks under it folded.
  { source: "blockJSON", type: "toggle", list: (ctx) => ctx.el("ul", { "data-node": "toggle_list" }), toHTML: item() },
  { source: "blockJSON", type: "quote", toHTML: (b, ctx) => [ctx.el("blockquote", {}, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))] },
  {
    source: "blockJSON",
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
    source: "blockJSON",
    type: "code",
    toHTML(b, ctx) {
      const id = language(ctx.text(b, "language"));
      return [ctx.el("pre", id ? { "data-language": id } : {}, ctx.el("code", {}, ctx.text(b, "title")))];
    },
  },
  { source: "blockJSON", type: "equation", toHTML: (b, ctx) => [ctx.el("div", { "data-node": "math_block" }, ctx.text(b, "title"))] },
  { source: "blockJSON", type: "divider", toHTML: (_, ctx) => [ctx.el("hr")] },
  {
    source: "blockJSON",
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
    (type): PastedBlockParser<"blockJSON"> => ({
      source: "blockJSON",
      type,
      toHTML(b, ctx) {
        const src = ctx.text(b, "link") || ctx.text(b, "source");
        const title = ctx.rich(b, "title");
        return safeURL(src) ? [ctx.el("p", {}, ctx.el("a", { href: src }, ...(title.length ? title : [src])))] : [];
      },
    }),
  ),
  ...["column_list", "column"].map((type): PastedBlockParser<"blockJSON"> => ({ source: "blockJSON", type, toHTML: (b, ctx) => ctx.children(b) })),
  ...["page", "alias", "table_row"].map((type): PastedBlockParser<"blockJSON"> => ({ source: "blockJSON", type, toHTML: () => [] })),
];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The inline placeholders Notion's paste reads: an equation, and a date, a day or a range, reading as its first day. */
export const inlineKinds: readonly PastedInlineParser<"blockJSON">[] = [
  {
    source: "blockJSON",
    annotation: "e",
    toHTML: (tex, ctx) => (typeof tex === "string" ? ctx.el("span", { "data-node": "math_inline" }, tex) : null),
  },
  {
    source: "blockJSON",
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

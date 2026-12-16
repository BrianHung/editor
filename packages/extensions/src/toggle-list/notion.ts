import type { PastedBlockParser } from "../clipboard/pasted-blocks";

/** A run of Notion's toggles as a toggle list, each one's title its summary and the blocks under it folded. */
export const notionToggles: PastedBlockParser<"notion"> = {
  source: "notion",
  type: "toggle",
  list: (ctx) => ctx.el("ul", { "data-node": "toggle_list" }),
  toHTML: (b, ctx) => [ctx.el("li", {}, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))],
};

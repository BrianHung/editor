import { InputRule } from "prosemirror-inputrules";
import type { Schema } from "prosemirror-model";
import type { MentionAttrs } from "./schema";

/** Find the page a typed title names, or `null` to leave the text as it is. */
export type ResolvePage = (title: string) => Omit<MentionAttrs, "kind"> | null;

/** `[[Title]]` becomes a mention of the page `resolve` finds for it. */
export const pageLinkRule = (schema: Schema, resolve: ResolvePage) =>
  new InputRule(/\[\[([^[\]\n]+)\]\]$/, (state, match, start, end) => {
    const type = schema.nodes.mention;
    const title = match[1]?.trim();
    const $start = state.doc.resolve(start);
    if (!type || !title || $start.parent.type.spec.code || !$start.parent.canReplaceWith($start.index(), $start.index(), type)) return null;
    const page = resolve(title);
    // The rule fires on the last `]`, which isn't in the document yet; `end` is where it would go.
    return page ? state.tr.replaceWith(start, end, type.create({ ...page, kind: "page" })) : null;
  });

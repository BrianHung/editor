import { InputRule } from "prosemirror-inputrules";
import { type MentionAttrs, mentionTypeFor } from "./schema";

/** Find the page a typed title names, or `null` to leave the text as it is. */
export type ResolvePage = (title: string) => Omit<MentionAttrs, "kind"> | null;

/** `[[Title]]` becomes a mention of the page `resolve` finds for it, outside code. */
export const pageLinkRule = (resolve: ResolvePage) =>
  new InputRule(
    /\[\[([^[\]\n]+)\]\]$/,
    (state, match, start, end) => {
      const type = mentionTypeFor(state, start, end);
      const title = match[1]?.trim();
      if (!type || !title) return null;
      const page = resolve(title);
      // The rule fires on the last `]`, which isn't in the document yet; `end` is where it would go.
      return page ? state.tr.replaceWith(start, end, type.create({ ...page, kind: "page" })) : null;
    },
    { inCodeMark: false },
  );

import {
  closedBefore,
  closingToken,
  container,
  delimiterFlanks,
  type Flank,
  type MarkdownItPlugin,
  type MarkdownSerializerState,
  type MarkSerializerSpec,
  type Token,
} from "@editor-components/markdown/rules";
import type { Node } from "prosemirror-model";

/* What the features' Markdown rules share. */

/** The serializer states writing an autolink's text (`<https://…>`), which isn't escaped. */
export const inAutolink = new WeakSet<MarkdownSerializerState>();

/** How a delimited mark is written: its delimiter, the one to use where that would join the run before (`__`), and the HTML element that says the same. */
export interface DelimiterSyntax {
  delimiter: string;
  underscores?: string | undefined;
  element: string;
}

/**
 * A writer for a mark written between delimiters (emphasis, strikethrough), choosing for each run
 * delimiters that read back as that run, or else the HTML element, whose tags need no flanking.
 *
 * A delimiter is used only where CommonMark reads it one way: an opening one after a space, or
 * between punctuation and a word; a closing one before a space, or between a word and punctuation
 * (`delimiterFlanks`). Between a word and punctuation an opening delimiter opens nothing
 * (`5*~~it~~*`), and between two punctuation marks it may close as well, pairing with what it
 * shouldn't. Opening right where a delimiter of the same character closed (`**b**` before `*c*`)
 * would join the two into one run that reads as neither, so it opens with `underscores` there,
 * which the same rule keeps out of a word.
 *
 * Delimiters move whitespace at either end of the run outside them (`expelEnclosingWhitespace`), so
 * it is what they stand against; tags keep it inside.
 */
export function delimiterWriter({ delimiter, underscores, element }: DelimiterSyntax): MarkSerializerSpec {
  // A mark never nests in itself: each close is the last open's.
  let close = delimiter;
  let tagged = false;
  return {
    open: (state, mark, parent, index) => {
      const flanks = delimiterFlanks(state, mark, parent, index);
      const reads = !flanks || (opens(flanks.open) && closes(flanks.close));
      const joins = closedBefore(state).endsWith(delimiter.charAt(0));
      tagged = !reads || (joins && !underscores);
      const [open, closing] = tagged ? [`<${element}>`, `</${element}>`] : joins && underscores ? [underscores, underscores] : [delimiter, delimiter];
      close = closing;
      return open;
    },
    close: () => close,
    mixable: true,
    // Read as each delimiter is written, after its own open or close has chosen it.
    get expelEnclosingWhitespace() {
      return !tagged;
    },
  };
}

/** Whether an opening delimiter between `before` and `after` only opens. */
const opens = ([before, after]: [Flank, Flank]) => before === "space" || (before === "punctuation" && after === "word");

/** Whether a closing delimiter between `before` and `after` only closes. */
const closes = ([before, after]: [Flank, Flank]) => after === "space" || (after === "punctuation" && before === "word");

/**
 * A toggle's container holds a heading and its blocks (a toggle heading) or a list (a toggle list):
 * the list's own tokens go, and blocks of their own are made one item, its first line the summary.
 * One pass over the tokens finds each toggle's close (`closingToken`), and a second writes them out
 * with the changes, so a document of many toggles reads in linear time.
 */
export const toggles: MarkdownItPlugin = (md) => {
  md.use(container("toggle"));
  md.core.ruler.push("toggles", (state) => {
    const { tokens } = state;
    const dropped = new Set<number>();
    // Tokens to put in before the one at an index.
    const added = new Map<number, Token[]>();
    const add = (at: number, token: Token) => added.set(at, [...(added.get(at) ?? []), token]);
    tokens.forEach((open, i) => {
      if (open.type !== "container_toggle_open") return;
      const end = closingToken(tokens, i);
      const close = tokens[end];
      if (close?.type !== "container_toggle_close") return;
      const first = tokens[i + 1];
      const last = tokens[end - 1];
      if (first?.type === "heading_open") {
        open.type = "container_toggle_heading_open";
        close.type = "container_toggle_heading_close";
      } else if (first?.type === "bullet_list_open" && last?.type === "bullet_list_close" && last.level === first.level) {
        dropped.add(i + 1).add(end - 1);
      } else {
        add(i + 1, new state.Token("list_item_open", "li", 1));
        add(end, new state.Token("list_item_close", "li", -1));
      }
    });
    if (!dropped.size && !added.size) return;
    const out: Token[] = [];
    tokens.forEach((token, i) => {
      out.push(...(added.get(i) ?? []));
      if (!dropped.has(i)) out.push(token);
    });
    state.tokens = out;
  });
};

/** Each list's and to-do's marker among `parent`'s children, by index, worked out once per parent (`listMarkers`). */
const known = new WeakMap<Node, readonly string[]>();

/**
 * The markers of `parent`'s lists and to-dos, in one pass. Two lists in a row would read back as
 * one, so a run of them alternates: bulleted lists and to-dos `-` and `*` (to-dos are written as
 * bulleted items, a row of them one list), numbered lists `.` and `)`.
 */
export function listMarkers(parent: Node): readonly string[] {
  let list = known.get(parent);
  if (list) return list;
  const out: string[] = [];
  // How many bulleted lists (a row of to-dos one) and numbered lists come right before.
  let bullets = 0;
  let numbered = 0;
  parent.forEach((child, _, i) => {
    const name = child.type.name;
    const next = parent.maybeChild(i + 1)?.type.name;
    out.push(name === "ordered_list" ? (numbered % 2 ? ") " : ". ") : bullets % 2 ? "* " : "- ");
    numbered = name === "ordered_list" ? numbered + 1 : 0;
    if (name === "bullet_list" || (name === "checklist_item" && next !== "checklist_item")) bullets++;
    else if (name !== "checklist_item") bullets = 0;
  });
  known.set(parent, (list = out));
  return list;
}

/**
 * The marker of the bulleted list or to-do at `index`: `-`, or `*` where it would otherwise run on
 * from the list before it (`listMarkers`).
 */
export const bulletAt = (parent: Node, index: number): "- " | "* " => (listMarkers(parent)[index] === "* " ? "* " : "- ");

import type { EditorState } from "prosemirror-state";
import { lineText } from "./context";
import { matchKeyword, matchLabel } from "./match";
import { type Active, type AutocompleteState, cursor, PENDING } from "./active";
import type { Completion, CompletionSection, CompletionOption } from "./types";

/* The list the sources' answers make: their options matched and ranked, and its submenus. */

/** A completion's section, the one already in `sections` by that name if there is one, which it is added to. */
function sectionOf(completion: Completion, sections: CompletionSection[]): CompletionSection | null {
  const given = completion.section;
  if (given === undefined) return null;
  const name = typeof given === "string" ? given : given.name;
  const known = sections.find((section) => section.name === name);
  if (known) return known;
  const section = typeof given === "string" ? { name } : given;
  sections.push(section);
  return section;
}

/**
 * The options of every source's answer that match its query, by label or keyword, ranked: by
 * section, then by score (a match's, plus `boost`), then in the order given. A source that answers
 * with `filter: false` keeps its own order.
 */
function sortOptions(active: readonly Active[], state: EditorState): CompletionOption[] {
  const pos = cursor(state) ?? 0;
  const options: (CompletionOption & { order: number })[] = [];
  const sections: CompletionSection[] = [];
  active.forEach((a, source) => {
    const result = a.result;
    if (!result) return;
    const query = lineText(state.doc, Math.min(result.queryFrom ?? result.from, pos), pos);
    result.options.forEach((completion: Completion, index) => {
      let score: number;
      let ranges: CompletionOption["match"] = [];
      if (result.filter === false) score = 1e9 - index;
      else {
        const found = matchLabel(completion.label, query);
        const word = found ? null : (completion.keywords ?? []).map((k) => matchKeyword(k, query)).find(Boolean);
        if (found) {
          score = found.score;
          ranges = found.ranges;
        } else if (word) score = word.score - 500;
        else return;
      }
      score += (completion.boost ?? 0) * 10;
      options.push({ completion, match: ranges, section: sectionOf(completion, sections), score, source, order: options.length });
    });
  });
  const ranked = [...sections].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || sections.indexOf(a) - sections.indexOf(b));
  const rank = ({ section }: CompletionOption) => (section ? ranked.findIndex((s) => s.name === section.name) : -1);
  return options.sort((a, b) => rank(a) - rank(b) || b.score - a.score || a.order - b.order).map(({ order: _, ...o }) => o);
}

/**
 * The list the sources' answers make, or null for none: their options ranked (`sortOptions`), kept
 * open while one is pending or while `keepEmpty` keeps it, and the highlight on the option it was on
 * in `previous`, if it is still there.
 */
export function buildOpen(active: readonly Active[], state: EditorState, previous: AutocompleteState | null): AutocompleteState | null {
  const isPending = active.some((a) => a.state === PENDING);
  const shown = active.flatMap((a) => (a.result ? [a.result] : []));
  if (!shown.length && !isPending) return null;
  const options = sortOptions(active, state);
  const first = [...shown].sort((a, b) => a.from - b.from)[0];
  const queryFrom = first ? (first.queryFrom ?? first.from) : (previous?.queryFrom ?? null);
  const length = queryFrom === null ? 0 : Math.max(0, (cursor(state) ?? queryFrom) - queryFrom);
  const matched = options.length ? length : (previous?.matched ?? 0);
  if (!options.length && !isPending) {
    // How many characters past the last match the list stays open: some, or any.
    const keeps = shown.flatMap((result) => {
      const keep = result.keepEmpty;
      return keep === true ? [Infinity] : typeof keep === "number" ? [keep] : [];
    });
    if (!keeps.length || length - matched > Math.max(...keeps)) return null;
  }
  // Waiting for a source that has said nothing yet: show "searching" only if it was asked for, or something was showing.
  if (!shown.length && !previous && !active.some((a) => a.state === PENDING && a.explicit)) return null;
  const closeOption = shown.some((result) => result.closeOption);
  let highlighted = options.length || closeOption ? 0 : -1;
  if (previous && previous.highlighted >= 0) {
    const was = previous.options[previous.highlighted]?.completion;
    const at = options.findIndex((o) => o.completion === was);
    if (at >= 0) highlighted = at;
  }
  return {
    options,
    highlighted,
    pending: isPending,
    from: first ? first.from : (previous?.from ?? null),
    queryFrom,
    placeholder: shown.map((result) => result.placeholder).find(Boolean),
    closeOption,
    matched,
    parent: null,
    path: [],
  };
}

/** The submenu of the option at `index`, in `list`'s place, or null where it has none. */
export function submenuOf(list: AutocompleteState, index: number): AutocompleteState | null {
  const parent = list.options[index];
  const submenu = parent?.completion.submenu;
  if (!parent || !submenu?.length) return null;
  const sections: CompletionSection[] = [];
  const options = submenu.map(
    (completion): CompletionOption => ({ completion, match: [], section: sectionOf(completion, sections), score: 0, source: parent.source }),
  );
  return { ...list, options, highlighted: 0, pending: false, closeOption: false, parent, path: [...list.path, index] };
}

/**
 * The list rebuilt, with the submenus `was` had open opened again where the same option is still at
 * the same index: an edit elsewhere keeps them, a new answer from the source goes back to the top.
 */
export function reopen(
  list: AutocompleteState | null,
  was: AutocompleteState | null,
  outer: readonly AutocompleteState[],
): { open: AutocompleteState | null; outer: readonly AutocompleteState[] } {
  const stack: AutocompleteState[] = [];
  let open = list;
  for (const [depth, index] of (was?.path ?? []).entries()) {
    const parent = outer[depth + 1]?.parent ?? was?.parent;
    const sub = open?.options[index]?.completion === parent?.completion && open ? submenuOf(open, index) : null;
    if (!open || !sub) break;
    stack.push({ ...open, highlighted: index });
    open = sub;
  }
  if (open && was && open.path.length === was.path.length && open.path.length && was.highlighted < open.options.length)
    open = { ...open, highlighted: was.highlighted };
  return { open, outer: stack };
}

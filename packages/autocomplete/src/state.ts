import { changedMapping, defineEffect, effectsIn } from "@editor-components/core";
import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
import { AddMarkStep, AttrStep, RemoveMarkStep, ReplaceStep, type StepMap } from "prosemirror-transform";
import type { AutocompleteOptions } from "./config";
import { anchoredAtEnd, lineText } from "./context";
import { match } from "./match";
import type { Completion, CompletionResult, CompletionSection, CompletionSource, Option } from "./types";

/*
 * The plugin's state: where each source is, the list built from their answers, and how a
 * transaction moves them on. Pure: asking the sources is the view's (`./view`).
 */

export const INACTIVE = 0;
export const PENDING = 1;
export const RESULT = 2;

/** One request for completions from one source: a new one each time the source is to be asked again. */
export type Request = { readonly explicit: boolean };

/** Where one source is: asked nothing, waiting on an answer, or answered. */
export interface Active {
  state: typeof INACTIVE | typeof PENDING | typeof RESULT;
  explicit: boolean;
  /** Its answer; while pending, the last one, still shown until the new one comes. */
  result: CompletionResult | null;
  /** While pending, the request the plugin view asks the source for; an answer to any other is stale. */
  request: Request | null;
  /** While pending, the changes since the request was made, to map its answer to this document. */
  maps: readonly StepMap[];
}

/** The open list: what `autocompleteOf` returns. */
export interface AutocompleteState {
  options: readonly Option[];
  /** The highlighted option's index, or -1. `options.length` is the close option, where the list has one. */
  highlighted: number;
  /** Whether a source is still answering; the options shown are its last answer. */
  pending: boolean;
  /** The start of the replaced range (the trigger), for the list to line up with; null until a source answers. */
  from: number | null;
  queryFrom: number | null;
  placeholder: string | undefined;
  /** Whether the list ends with an option that closes it; its index is `options.length`. */
  closeOption: boolean;
  /** @internal How long the query was when options last matched it, for `keepEmpty` given as a number. */
  matched: number;
  /** The option whose submenu this is, or null for the list itself. */
  parent: Option | null;
  /** The index of each open submenu's option in the list it opened from, outermost first: empty for the list itself. */
  path: readonly number[];
}

/** The list on screen, as `setCompletionList` names it. */
export interface List {
  /** The listbox's id, which the text's `aria-controls` names. */
  id: string;
  /** Whether it moves its own highlight and picks with its own keys. */
  ownKeys: boolean;
  /** Its accessible name, which announcements read. */
  label: string | undefined;
}

export interface PluginState {
  /** The sources, in order: the editor's when it last was configured. */
  sources: readonly CompletionSource[];
  /** Where each of `sources` is. */
  active: readonly Active[];
  open: AutocompleteState | null;
  /** Escape closed a list whose range started here: answers starting here are ignored until the cursor leaves the word (back to its start or before). */
  dismissed: number | null;
  /** Whether Enter or Tab was pressed while a source was still answering: it acts once the answers are in. */
  held: boolean;
  /** The list on screen; set by the React parts. */
  list: List | null;
  /** The lists mounted before it, oldest first: the last comes back when it goes. */
  under: readonly List[];
  /** The lists the open submenus opened from, outermost first. */
  outer: readonly AutocompleteState[];
}

/** A source's answer to a request, made when the document had `at` of the request's `maps`. */
export interface Answer {
  request: Request;
  at: number;
  result: CompletionResult | null;
}

/** Ask every source, as ⌃Space does. */
export const startEffect = defineEffect<null>();
/** Close the list; with `true`, keep it closed for the rest of the word, as Escape does. */
export const closeEffect = defineEffect<boolean>();
/** Highlight the option at an index. */
export const highlightEffect = defineEffect<number>();
/** Show the submenu of the option at an index, or go back from one (null). */
export const submenuEffect = defineEffect<number | null>();
/** Name the list on screen. */
export const listEffect = defineEffect<List>();
/** The list of this id went, or the one on screen (null): the one under it comes back. */
export const listGoneEffect = defineEffect<string | null>();
/** Hold Enter or Tab until the sources answer (true), or let it go (false). */
export const holdEffect = defineEffect<boolean>();
/** Sources' answers to their requests. */
export const answerEffect = defineEffect<readonly Answer[]>();

export const key = new PluginKey<PluginState>("autocomplete");

export const inactive: Active = { state: INACTIVE, explicit: false, result: null, request: null, maps: [] };
export const pending = (explicit: boolean, result: CompletionResult | null = null): Active => ({
  state: PENDING,
  explicit,
  result,
  request: { explicit },
  maps: [],
});

export const cursor = (state: EditorState) => (state.selection.empty ? state.selection.head : null);

/**
 * Typing (text in at an empty cursor, or an input method rewriting the text before it) and Backspace
 * keep a list going. An edit that leaves the cursor where it was (a collaborator's, elsewhere) is
 * mapped. Anything else that moves the cursor closes it.
 */
function changeKind(tr: Transaction, before: EditorState): "typing" | "backspace" | "mapped" | "other" | "none" {
  // Steps that only set attributes or marks (a block's id written after typing, the suggest mode's
  // insertion mark on what was typed) move no text, so they are no edit here.
  const steps = tr.steps.filter((step) => !(step instanceof AttrStep || step instanceof AddMarkStep || step instanceof RemoveMarkStep));
  if (!steps.length) return tr.selectionSet && !tr.selection.eq(before.selection) ? "other" : "none";
  if (!tr.selection.empty) return "other";
  const { from, to, empty, head } = before.selection;
  const step = steps.length === 1 ? steps[0] : undefined;
  if (step instanceof ReplaceStep) {
    const text = step.slice.size > 0 && step.slice.content.childCount <= 1 && step.slice.content.firstChild?.isText;
    const atCursor = (step.from === from && step.to === to) || (empty && step.from < from && step.to === from);
    if (text && atCursor) return tr.selection.head === step.from + step.slice.size ? "typing" : "other";
    if (step.slice.size === 0 && empty && step.to === from && tr.selection.head === step.from) return "backspace";
  }
  // Untouched by the edit: not at an insertion point, not deleted, and still where the edit put it.
  const mapping = changedMapping(tr);
  const left = mapping.mapResult(head, -1);
  const right = mapping.mapResult(head, 1);
  return empty && !left.deleted && left.pos === right.pos && tr.selection.head === left.pos ? "mapped" : "other";
}

export function mapResult(result: CompletionResult, map: { map(pos: number, assoc?: number): number }): CompletionResult {
  return {
    ...result,
    from: map.map(result.from, -1),
    queryFrom: map.map(result.queryFrom ?? result.from, -1),
    to: result.to === undefined ? undefined : map.map(result.to, 1),
  };
}

export function valid(result: CompletionResult, state: EditorState, pos: number): boolean {
  const { validFor } = result;
  if (!validFor) return false;
  const from = result.queryFrom ?? result.from;
  const query = lineText(state.doc, from, pos);
  return typeof validFor === "function" ? validFor(query, from, pos, state) : anchored(validFor).test(query);
}

/** `expr` with a `^` at its start and a `$` at its end, each added where it is missing, as CodeMirror's `ensureAnchor`. */
function anchored(expr: RegExp): RegExp {
  const { source } = expr;
  const start = !source.startsWith("^");
  const end = !anchoredAtEnd(source);
  return start || end ? new RegExp(`${start ? "^" : ""}(?:${source})${end ? "$" : ""}`, expr.flags) : expr;
}

/** Whether the cursor is still in the result's query: not back before it, over the trigger. */
export function stillIn(result: CompletionResult, pos: number): boolean {
  return pos >= (result.queryFrom ?? result.from);
}

function updateActive(a: Active, kind: ReturnType<typeof changeKind>, tr: Transaction, state: EditorState, typing: boolean): Active {
  if (kind === "other") return inactive;
  let next = a;
  if (tr.docChanged && (a.result || a.request)) {
    const mapping = changedMapping(tr);
    next = { ...a, result: a.result && mapResult(a.result, mapping), maps: a.request ? [...a.maps, ...mapping.maps] : a.maps };
  }
  if (kind === "typing" && next.state === INACTIVE && typing) return pending(false);
  if (kind !== "none" && next.state !== INACTIVE && next.result) {
    const pos = cursor(state);
    if (pos === null || !stillIn(next.result, pos)) return kind === "typing" && typing ? pending(false) : inactive;
    if (next.state === RESULT && !valid(next.result, state, pos)) return pending(next.explicit, next.result);
  }
  return next;
}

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

function sortOptions(active: readonly Active[], state: EditorState): Option[] {
  const pos = cursor(state) ?? 0;
  const options: (Option & { order: number })[] = [];
  const sections: CompletionSection[] = [];
  active.forEach((a, source) => {
    const result = a.result;
    if (!result) return;
    const query = lineText(state.doc, Math.min(result.queryFrom ?? result.from, pos), pos);
    result.options.forEach((completion: Completion, index) => {
      let score: number;
      let ranges: Option["match"] = [];
      if (result.filter === false) score = 1e9 - index;
      else {
        const found = match(completion.label, query);
        const word = found ? null : (completion.keywords ?? []).map((k) => match(k, query)).find(Boolean);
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
  const rank = ({ section }: Option) => (section ? ranked.findIndex((s) => s.name === section.name) : -1);
  return options.sort((a, b) => rank(a) - rank(b) || b.score - a.score || a.order - b.order).map(({ order: _, ...o }) => o);
}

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
  const options = submenu.map((completion): Option => ({ completion, match: [], section: sectionOf(completion, sections), score: 0, source: parent.source }));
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

/**
 * The sources' states with `answers` taken in, each mapped to this document. An answer goes to the
 * source still waiting on its request, wherever that source now is, as CodeMirror's `RunningQuery`
 * finds its own; an answer no source waits on is stale and dropped.
 */
function takeAnswers(active: readonly Active[], answers: readonly Answer[], state: EditorState, dismissed: number | null): readonly Active[] {
  let next: Active[] | null = null;
  for (const answer of answers) {
    const index = (next ?? active).findIndex((a) => a.state === PENDING && a.request === answer.request);
    const a = (next ?? active)[index];
    if (!a) continue;
    // The changes made since the source was asked.
    const since = a.maps.slice(answer.at);
    let result = answer.result;
    if (result && since.length) result = mapResult(result, { map: (pos, assoc) => since.reduce((p, map) => map.map(p, assoc), pos) });
    if (result && dismissed !== null && result.from === dismissed) result = null;
    const pos = cursor(state);
    next ??= [...active];
    if (!result || pos === null || !stillIn(result, pos)) next[index] = inactive;
    else if (since.length && !valid(result, state, pos)) next[index] = pending(a.explicit, result);
    else next[index] = { state: RESULT, explicit: a.explicit, result, request: null, maps: [] };
  }
  return next ?? active;
}

/** The plugin state of a new editor: every source asked nothing, and no list. */
export const initAutocomplete = (state: EditorState, read: (state: EditorState) => Required<AutocompleteOptions>): PluginState => ({
  sources: read(state).sources,
  active: read(state).sources.map(() => inactive),
  open: null,
  dismissed: null,
  held: false,
  list: null,
  under: [],
  outer: [],
});

/** What a transaction's effects change besides the list itself. */
interface Settings {
  active: readonly Active[];
  dismissed: number | null;
  held: boolean;
  list: List | null;
  under: readonly List[];
}

/** The sources, the dismissal, the held key and the list on screen after `tr`'s effects, in order. */
function takeEffects(tr: Transaction, settings: Settings, open: AutocompleteState | null, state: EditorState): Settings {
  let { active, dismissed, held, list, under } = settings;
  for (const effect of effectsIn(tr)) {
    if (effect.is(startEffect)) {
      active = active.map(() => pending(true));
      dismissed = null;
    } else if (effect.is(closeEffect)) {
      if (effect.value) dismissed = open?.from ?? null;
      active = active.map(() => inactive);
      held = false;
    } else if (effect.is(holdEffect)) held = effect.value;
    else if (effect.is(listEffect)) {
      const { id } = effect.value;
      under = under.filter((l) => l.id !== id).concat(list && list.id !== id ? [list] : []);
      list = effect.value;
    } else if (effect.is(listGoneEffect)) {
      const id = effect.value ?? list?.id;
      if (list && list.id === id) {
        list = under[under.length - 1] ?? null;
        under = under.slice(0, -1);
      } else under = under.filter((l) => l.id !== id);
    } else if (effect.is(answerEffect)) active = takeAnswers(active, effect.value, state, dismissed);
  }
  return { active, dismissed, held, list, under };
}

/** The highlight and the open submenus after `tr`'s effects on the list. */
function navigate(tr: Transaction, open: AutocompleteState | null, outer: readonly AutocompleteState[]) {
  for (const effect of effectsIn(tr)) {
    if (!open) break;
    if (effect.is(highlightEffect)) {
      if (effect.value >= 0 && effect.value < open.options.length + (open.closeOption ? 1 : 0)) open = { ...open, highlighted: effect.value };
    } else if (effect.is(submenuEffect) && effect.value !== null) {
      const sub = submenuOf(open, effect.value);
      if (!sub) continue;
      outer = [...outer, { ...open, highlighted: effect.value }];
      open = sub;
    } else if (effect.is(submenuEffect) && outer.length) {
      open = outer[outer.length - 1] ?? null;
      outer = outer.slice(0, -1);
    }
  }
  return { open, outer };
}

/** Where Escape closed the list after `tr`: mapped, until anything but typing moves the cursor or it leaves the word. */
function mapDismissed(dismissed: number | null, kind: ReturnType<typeof changeKind>, tr: Transaction, state: EditorState): number | null {
  if (dismissed === null || kind === "other") return null;
  const mapped = changedMapping(tr).map(dismissed, -1);
  // The cursor back at the range's start (the trigger deleted) or before it has left the word.
  return (cursor(state) ?? -1) <= mapped ? null : mapped;
}

/**
 * `value` for the sources of a reconfigured editor, matched by identity, as CodeMirror's are: a source
 * kept keeps its state, a new one starts afresh, and when any changed the list closes, its options
 * being from sources that moved or went.
 */
function reconfigured(value: PluginState, sources: readonly CompletionSource[]): PluginState {
  if (sources.length === value.sources.length && sources.every((source, i) => source === value.sources[i])) return { ...value, sources };
  const active = sources.map((source) => value.active[value.sources.indexOf(source)] ?? inactive);
  return { ...value, sources, active, open: null, outer: [] };
}

/**
 * The plugin state after a transaction: which sources are to be asked again, their answers mapped
 * and taken in, and the list built from them, with its highlight and submenus.
 */
export function applyAutocomplete(
  tr: Transaction,
  value: PluginState,
  before: EditorState,
  state: EditorState,
  read: (state: EditorState) => Required<AutocompleteOptions>,
): PluginState {
  const kind = changeKind(tr, before);
  const { sources, activateOnTyping } = read(state);
  if (sources !== value.sources) value = reconfigured(value, sources);
  const settings = takeEffects(
    tr,
    {
      active: value.active.map((a) => updateActive(a, kind, tr, state, activateOnTyping)),
      dismissed: mapDismissed(value.dismissed, kind, tr, state),
      // A held key is for the text it was pressed on: an edit or a move lets it go.
      held: (kind === "none" || kind === "mapped") && value.held,
      list: value.list,
      under: value.under,
    },
    value.open,
    state,
  );
  const changed = settings.active.some((a, i) => a !== value.active[i]);
  let { open, outer } = value;
  if (changed || (open && tr.docChanged)) ({ open, outer } = reopen(buildOpen(settings.active, state, outer[0] ?? open), open, outer));
  ({ open, outer } = navigate(tr, open, outer));
  const { active, dismissed, held, list, under } = settings;
  if (
    !changed &&
    open === value.open &&
    outer === value.outer &&
    dismissed === value.dismissed &&
    held === value.held &&
    list === value.list &&
    under === value.under
  )
    return value;
  return { ...value, active, open, outer, dismissed, held, list, under };
}

/** The open list, or null while it is closed: its options, the highlighted one, and the range they replace. */
export function autocompleteOf(state: EditorState): AutocompleteState | null {
  return key.getState(state)?.open ?? null;
}

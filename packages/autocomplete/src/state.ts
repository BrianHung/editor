import {
  type ChangeDetails,
  type ChangeReason,
  type ChangeSource,
  type Extension,
  StateEffect,
  Facet,
  changedMapping,
  changeListener,
  effectsIn,
  isChangeCanceled,
  sourceOf,
  union,
} from "@editor-components/core";
import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
import { AddMarkStep, AttrStep, RemoveMarkStep, ReplaceStep, type StepMap } from "prosemirror-transform";
import { anchoredAtEnd, lineText, type CompletionResult, type CompletionSource, type CompletionOption } from "./completion";
import { buildOpen, reopen, submenuOf } from "./list";
import { cursor, INACTIVE, PENDING, RESULT } from "./status";

export { cursor, PENDING } from "./status";

/*
 * Where each source is, and the open list: what the plugin's state (`./state`) and the list it
 * builds (`./list`) both read.
 */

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

/** The open list: what `autocompletionOf` returns. */
export interface CompletionState {
  options: readonly CompletionOption[];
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
  parent: CompletionOption | null;
  /** The index of each open submenu's option in the list it opened from, outermost first: empty for the list itself. */
  path: readonly number[];
  /** Why the highlight is where it is: `"keyboard"` or `"pointer"` once a person moved it, `"input"` as typing narrows the list. */
  highlightReason: ChangeReason;
  /** Whether a person has moved the highlight, by a key or the pointer, since the list opened: a preview beside it waits for that. */
  moved: boolean;
}

/*
 * The plugin's state: where each source is, the list built from their answers, and how a
 * transaction moves them on. Pure: asking the sources is the view's (`./view`).
 */

/** The list on screen, as `autocompletion.setList` names it. */
export interface List {
  /** The listbox's id, which the text's `aria-controls` names. */
  id: string;
  /** Whether it moves its own highlight and picks with its own keys. */
  ownKeys: boolean;
  /** Its accessible name, which announcements read. */
  label: string | undefined;
  /** How many options a row holds: more than one in a grid, where ↑ ↓ move a row and ← → an option. */
  columns: number;
}

/** The plugin's state: the sources and where each is, and the list on screen. */
export interface PluginState {
  /** The sources, in order: the editor's when it last was configured. */
  sources: readonly CompletionSource[];
  /** Where each of `sources` is. */
  active: readonly Active[];
  open: CompletionState | null;
  /** Escape closed a list whose range started here: answers starting here are ignored until the cursor leaves the word (back to its start or before). */
  dismissed: number | null;
  /** Whether Enter or Tab was pressed while a source was still answering: it acts once the answers are in. */
  held: boolean;
  /** Whether an option whose `apply` is a function was just picked: its edit, next, is no typing. */
  picked: boolean;
  /** The list on screen; set by the React parts. */
  list: List | null;
  /** The lists mounted before it, oldest first: the last comes back when it goes. */
  under: readonly List[];
  /** The lists the open submenus opened from, outermost first. */
  outer: readonly CompletionState[];
  /** What last opened, closed or moved the list, for its listeners (`autocompletion`'s `onOpenChange`, …). */
  source: ChangeSource;
  /** What last asked the sources: the answers are marked with it, so a list typing opened says `"input"`. */
  asked: ChangeSource;
}

/** A source's answer to a request, made when the document had `at` of the request's `maps`. */
export interface Answer {
  request: Request;
  at: number;
  result: CompletionResult | null;
}

/** Ask every source, as ⌃Space does. */
export const startEffect = StateEffect.define<null>({ name: "startEffect" });
/** Close the list; with `true`, keep it closed for the rest of the word, as Escape does. */
export const closeEffect = StateEffect.define<boolean>({ name: "closeEffect" });
/** Highlight the option at an index; why is the transaction's (`markSource`). */
export const highlightEffect = StateEffect.define<number>({ name: "highlightEffect" });
/** Show the submenu of the option at an index, or go back from one (null). */
export const submenuEffect = StateEffect.define<number | null>({ name: "submenuEffect" });
/** Name the list on screen. */
export const listEffect = StateEffect.define<List>({ name: "listEffect" });
/** The list of this id went, or the one on screen (null): the one under it comes back. */
export const listGoneEffect = StateEffect.define<string | null>({ name: "listGoneEffect" });
/** An option whose `apply` is a string was picked: the transaction that puts it in carries this. */
export const appliedEffect = StateEffect.define<true>({ name: "completionApplied" });

/** An option whose `apply` is a function was picked: the transaction it makes carries this. */
export const pickedEffect = StateEffect.define<true>({ name: "pickedEffect" });
/** Hold Enter or Tab until the sources answer (true), or let it go (false). */
export const holdEffect = StateEffect.define<boolean>({ name: "holdEffect" });
/** Sources' answers to their requests. */
export const answerEffect = StateEffect.define<readonly Answer[]>({ name: "answerEffect" });

export const key = new PluginKey<PluginState>("autocomplete");

/** Whether `tr`, applied to `state`, puts a picked option in: an undo event of its own (`ownUndoEvent`). */
export const isPick = (tr: Transaction, state: EditorState): boolean =>
  tr.docChanged && (StateEffect.valuesOf(tr, appliedEffect).length > 0 || !!key.getState(state)?.picked);

/** A source asked nothing. */
const inactive: Active = { state: INACTIVE, explicit: false, result: null, request: null, maps: [] };
/** A source to be asked (again), its last answer shown meanwhile. */
const pending = (explicit: boolean, result: CompletionResult | null = null): Active => ({
  state: PENDING,
  explicit,
  result,
  request: { explicit },
  maps: [],
});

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

/** `result` mapped through a change: its range, the replaced text kept inside it. */
function mapResult(result: CompletionResult, map: { map(pos: number, assoc?: number): number }): CompletionResult {
  return {
    ...result,
    from: map.map(result.from, -1),
    queryFrom: map.map(result.queryFrom ?? result.from, -1),
    to: result.to === undefined ? undefined : map.map(result.to, 1),
  };
}

/** Whether `result` still holds for the query up to `pos`, by its `validFor`, so the source needn't be asked again. */
export function valid(result: CompletionResult, state: EditorState, pos: number): boolean {
  const { validFor } = result;
  if (!validFor) return false;
  const from = result.queryFrom ?? result.from;
  const query = lineText(state.doc, from, pos);
  return typeof validFor === "function" ? validFor(query, from, pos, state) : anchored(validFor).test(query);
}

/** `expr` with a `^` at its start and a `$` at its end, each added where it is missing, so it matches only at the text's end. */
function anchored(expr: RegExp): RegExp {
  const { source } = expr;
  const start = !source.startsWith("^");
  const end = !anchoredAtEnd(source);
  return start || end ? new RegExp(`${start ? "^" : ""}(?:${source})${end ? "$" : ""}`, expr.flags) : expr;
}

/** Whether the cursor is still in the result's query: not back before it, over the trigger. */
function stillIn(result: CompletionResult, pos: number): boolean {
  return pos >= (result.queryFrom ?? result.from);
}

/**
 * A source after `tr`'s edit (of `kind`): its answer and its request's changes mapped; asked again
 * when typing starts or goes past what its answer is `valid` for; given up when the cursor leaves its
 * query, or an edit other than typing moves it.
 */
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

/**
 * The sources' states with `answers` taken in, each mapped to this document. An answer goes to the
 * source still waiting on its request, wherever that source now is; an answer no source waits on is stale and dropped.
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
export const initAutocomplete = (state: EditorState, read: (state: EditorState) => ResolvedAutocompletionOptions): PluginState => ({
  sources: read(state).sources,
  active: read(state).sources.map(() => inactive),
  open: null,
  dismissed: null,
  held: false,
  picked: false,
  list: null,
  under: [],
  outer: [],
  source: { reason: "imperative" },
  asked: { reason: "imperative" },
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
function takeEffects(tr: Transaction, settings: Settings, open: CompletionState | null, state: EditorState): Settings {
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

/** Whether a person moved the highlight: by a key or the pointer, not by code or by typing. */
const byPerson = (reason: ChangeReason) => reason === "keyboard" || reason === "pointer";

/** The highlight and the open submenus after `tr`'s effects on the list, which `reason` made. */
function navigate(tr: Transaction, open: CompletionState | null, outer: readonly CompletionState[], reason: ChangeReason) {
  for (const effect of effectsIn(tr)) {
    if (!open) break;
    if (effect.is(highlightEffect)) {
      if (effect.value >= 0 && effect.value < open.options.length + (open.closeOption ? 1 : 0))
        open = { ...open, highlighted: effect.value, highlightReason: reason, moved: open.moved || byPerson(reason) };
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
 * `value` for the sources of a reconfigured editor, matched by identity: a source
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
  read: (state: EditorState) => ResolvedAutocompletionOptions,
): PluginState {
  const kind = value.picked && tr.docChanged ? "mapped" : changeKind(tr, before);
  const picked = effectsIn(tr).some((effect) => effect.is(pickedEffect));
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
  const marked = sourceOf(tr, before);
  // Typing carries no mark of its own: an edit the list follows as typed is input.
  const source = marked.reason === "imperative" && (kind === "typing" || kind === "backspace") ? { reason: "input" } : marked;
  const changed = settings.active.some((a, i) => a !== value.active[i]);
  let { open, outer } = value;
  if (changed || (open && tr.docChanged)) {
    ({ open, outer } = reopen(buildOpen(settings.active, state, outer[0] ?? open), open, outer));
    if (open && !value.open) open = { ...open, highlightReason: source.reason };
  }
  ({ open, outer } = navigate(tr, open, outer, source.reason));
  const next = made(value, { ...settings, open, outer, picked }, changed, source, tr);
  if (!isChangeCanceled(tr, key, { value, next, before, after: state })) return next;
  // A listener canceled the change: a move or a key leaves the list as it was; an edit closes it
  // for the word, as Escape does.
  if (!tr.docChanged) return value;
  const was = value.open?.from ?? null;
  const dismissed = open?.from ?? (was === null ? settings.dismissed : changedMapping(tr).map(was, -1));
  const closed = { ...settings, active: settings.active.map(() => inactive), dismissed, held: false, open: null, outer: [], picked };
  return made(value, closed, true, source, tr);
}

/** The plugin state `value` becomes with `next`'s parts: `value` itself where none changed. */
function made(
  value: PluginState,
  next: Pick<PluginState, "active" | "open" | "outer" | "dismissed" | "held" | "picked" | "list" | "under">,
  changed: boolean,
  source: ChangeSource,
  tr: Transaction,
): PluginState {
  const { active, open, outer, dismissed, held, picked, list, under } = next;
  if (
    !changed &&
    open === value.open &&
    outer === value.outer &&
    dismissed === value.dismissed &&
    held === value.held &&
    picked === value.picked &&
    list === value.list &&
    under === value.under
  )
    return value;
  const moved = open !== value.open || outer !== value.outer;
  const asked = changed && !StateEffect.valuesOf(tr, answerEffect).length ? source : value.asked;
  return { ...value, active, open, outer, dismissed, held, picked, list, under, source: moved ? source : value.source, asked };
}

/** What has been typed after the open list's trigger: `ad` in `@ad`; empty while it is closed. */
export function queryOf(state: EditorState): string {
  return queryText(key.getState(state)?.open, state);
}

/** What has been typed after `open`'s trigger, in `state`. */
function queryText(open: CompletionState | null | undefined, state: EditorState): string {
  const at = open?.queryFrom;
  const to = state.selection.from;
  return at == null || at > to ? "" : state.doc.textBetween(at, to, "\n", "\ufffc");
}

/** What `autocompletion`'s listeners hear: each value as it changes, with why, before it is kept. `details.cancel()` refuses it. */
export interface AutocompletionListeners {
  /**
   * The list opened (typing a trigger, ⌃Space) or closed (Escape, a pick, the text losing focus,
   * `"focus-out"`). Canceling an open closes it for the rest of the word, as Escape does.
   */
  onOpenChange?: ((open: boolean, details: ChangeDetails) => void) | undefined;
  /** What has been typed after the trigger changed (`"input"`). Canceling it closes the list for the rest of the word. */
  onQueryChange?: ((query: string, details: ChangeDetails) => void) | undefined;
  /** The highlight moved: by a key (`"keyboard"`), the pointer (`"pointer"`), or typing that narrowed the list (`"input"`). */
  onHighlightChange?: ((index: number, details: ChangeDetails) => void) | undefined;
}

/** Why the list changed, as the plugin worked it out: a list an answer opened says what asked. */
const listSource = (_tr: Transaction, _before: EditorState, value: PluginState): ChangeSource => value.source;

/**
 * The change listeners for `listeners`, as `autocompletion({ onOpenChange, … })` gives them. Opening
 * or closing is one change: the query and the highlight it brings or drops aren't heard apart.
 */
export function autocompleteListener({ onOpenChange, onQueryChange, onHighlightChange }: AutocompletionListeners): Extension {
  const options = { source: listSource };
  return union(
    changeListener(key, (value) => !!value.open, onOpenChange, options),
    changeListener(key, (value, state) => (value.open ? queryText(value.open, state) : undefined), onQueryChange, options),
    changeListener(key, (value) => value.open?.highlighted, onHighlightChange, options),
  );
}

/** The open list, or null while it is closed: its options, the highlighted one, and the range they replace. */
export function autocompletionOf(state: EditorState): CompletionState | null {
  return key.getState(state)?.open ?? null;
}

/** Options for `autocompletion`. */
export interface AutocompletionOptions extends AutocompletionListeners {
  /** Where completions come from: tried in order, every one shown, grouped by section. More can be added with `completionSources.of`. */
  sources?: readonly CompletionSource[] | undefined;
  /** Ask the sources as you type. Otherwise only ⌃Space (or `autocompletion.open`) does. Default true. */
  activateOnTyping?: boolean | undefined;
  /** Close the list when the text loses focus. Default true. */
  closeOnBlur?: boolean | undefined;
  /**
   * A menu's keys for submenus: → opens the highlighted option's, and ← or Escape goes back to the
   * list it opened from. Without them, Enter, Tab or a click opens one, ← and → move the caret, and
   * Escape closes the whole list. Default false.
   */
  submenuKeys?: boolean | undefined;
}

/** The options besides the sources, each set. */
type Config = Omit<ResolvedAutocompletionOptions, "sources">;

/** The options that configure the list, besides its listeners. */
type Settings_ = Omit<AutocompletionOptions, keyof AutocompletionListeners>;

/** `AutocompletionOptions` with each option set, from the inputs or the defaults; the listeners are `autocompleteListener`'s. */
export type ResolvedAutocompletionOptions = { [K in keyof Settings_]-?: Exclude<Settings_[K], undefined> };

const first = <T>(higher: T): T => higher;

/** The options besides the sources; of several, the highest priority that sets an option wins. */
export const autocompleteConfig = Facet.define<Omit<Settings_, "sources">, Config>({
  name: "autocompleteConfig",
  // `autocompletion` is given by each menu that needs it, and an app overrides a menu's options with a higher one.
  combine: (inputs) =>
    Facet.combineConfig(
      inputs,
      { activateOnTyping: true, closeOnBlur: true, submenuKeys: false },
      { activateOnTyping: first, closeOnBlur: first, submenuKeys: first },
    ),
});

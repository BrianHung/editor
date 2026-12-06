import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { AttrStep, ReplaceStep, type StepMap } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { CompletionContext } from "./context";
import { match } from "./match";
import type { Completion, CompletionResult, CompletionSection, CompletionSource, Option } from "./types";

const INACTIVE = 0;
const PENDING = 1;
const RESULT = 2;

/** A source's query in flight. */
interface Running {
  context: CompletionContext;
  promise: Promise<CompletionResult | null>;
}

/** Where one source is: asked nothing, waiting on an answer, or answered. */
interface Active {
  state: typeof INACTIVE | typeof PENDING | typeof RESULT;
  explicit: boolean;
  /** Its answer; while pending, the last one, still shown until the new one comes. */
  result: CompletionResult | null;
  query: Running | null;
  /** The changes since `query` was asked, to map its answer to this document. */
  maps: readonly StepMap[];
}

/** The open list. */
export interface Open {
  options: readonly Option[];
  /** The highlighted option, or -1. */
  selected: number;
  /** Whether a source is still answering; the options shown are its last answer. */
  pending: boolean;
  /** The start of the replaced range (the trigger), for the list to line up with; null until a source answers. */
  from: number | null;
  queryFrom: number | null;
  placeholder: string | undefined;
  /** Whether the list ends with an option that closes it; its index is `options.length`. */
  closeOption: boolean;
  /** How long the query was when options last matched it, for `keepEmpty` given as a number. */
  matched: number;
}

interface AutocompleteState {
  active: readonly Active[];
  open: Open | null;
  /** Escape closed a list whose range started here: answers starting here are ignored until the cursor leaves the word (back to its start or before). */
  dismissed: number | null;
  /** Enter or Tab pressed while a source was still answering: it acts once the answers are in. */
  held: KeyboardEvent | null;
  id: string;
}

type Meta =
  | { type: "start" }
  | { type: "close"; dismiss: boolean }
  | { type: "select"; index: number }
  | { type: "hold"; event: KeyboardEvent | null }
  | { type: "running"; source: number; query: Running }
  | { type: "answer"; source: number; query: Running | null; result: CompletionResult | null };

const key = new PluginKey<AutocompleteState>("autocomplete");
const inFlight = new WeakMap<EditorView, Set<Running>>();
const inactive: Active = { state: INACTIVE, explicit: false, result: null, query: null, maps: [] };
const pending = (explicit: boolean, result: CompletionResult | null = null): Active => ({ state: PENDING, explicit, result, query: null, maps: [] });

const cursor = (state: EditorState) => (state.selection.empty ? state.selection.head : null);

/**
 * Typing (text in at an empty cursor, or an input method rewriting the text before it) and Backspace
 * keep a list going. An edit that leaves the cursor where it was (a collaborator's, elsewhere) is
 * mapped. Anything else that moves the cursor closes it.
 */
function changeKind(tr: Transaction, before: EditorState): "typing" | "backspace" | "mapped" | "other" | "none" {
  // An edit that only sets attributes (a block's id, written after typing) moves no text, so it is no edit here.
  if (!tr.docChanged || tr.steps.every((step) => step instanceof AttrStep)) return tr.selectionSet && !tr.selection.eq(before.selection) ? "other" : "none";
  if (!tr.selection.empty) return "other";
  const { from, to, empty, head } = before.selection;
  if (tr.steps.length === 1 && tr.steps[0] instanceof ReplaceStep) {
    const step = tr.steps[0] as ReplaceStep & { from: number; to: number };
    const text = step.slice.size > 0 && step.slice.content.childCount <= 1 && step.slice.content.firstChild?.isText;
    const atCursor = (step.from === from && step.to === to) || (empty && step.from < from && step.to === from);
    if (text && atCursor) return tr.selection.head === step.from + step.slice.size ? "typing" : "other";
    if (step.slice.size === 0 && empty && step.to === from && tr.selection.head === step.from) return "backspace";
  }
  // Untouched by the edit: not at an insertion point, not deleted, and still where the edit put it.
  const left = tr.mapping.mapResult(head, -1);
  const right = tr.mapping.mapResult(head, 1);
  return empty && !left.deleted && left.pos === right.pos && tr.selection.head === left.pos ? "mapped" : "other";
}

function mapResult(result: CompletionResult, map: { map(pos: number, assoc?: number): number }): CompletionResult {
  return {
    ...result,
    from: map.map(result.from, -1),
    queryFrom: map.map(result.queryFrom ?? result.from, -1),
    to: result.to === undefined ? undefined : map.map(result.to, 1),
  };
}

function valid(result: CompletionResult, state: EditorState, pos: number): boolean {
  const { validFor } = result;
  if (!validFor) return false;
  const from = result.queryFrom ?? result.from;
  const query = state.doc.textBetween(from, pos, "\n", "￼");
  return typeof validFor === "function"
    ? validFor(query, from, pos, state)
    : new RegExp(validFor.source.startsWith("^") ? validFor.source : `^(?:${validFor.source})$`, validFor.flags).test(query);
}

/** Whether the cursor is still in the result's query: not back before it, over the trigger. */
function stillIn(result: CompletionResult, pos: number | null): boolean {
  return pos !== null && pos >= (result.queryFrom ?? result.from);
}

function updateActive(a: Active, kind: ReturnType<typeof changeKind>, tr: Transaction, state: EditorState, typing: boolean): Active {
  if (kind === "other") return inactive;
  let next = a;
  if (tr.docChanged && (a.result || a.query))
    next = { ...a, result: a.result && mapResult(a.result, tr.mapping), maps: a.query ? [...a.maps, ...tr.mapping.maps] : a.maps };
  if (kind === "typing" && next.state === INACTIVE && typing) return pending(false);
  if (kind !== "none" && next.state !== INACTIVE && next.result) {
    const pos = cursor(state);
    if (!stillIn(next.result, pos)) return kind === "typing" && typing ? pending(false) : inactive;
    if (next.state === RESULT && !valid(next.result, state, pos!)) return { ...pending(next.explicit, next.result), query: null };
  }
  return next;
}

function sortOptions(active: readonly Active[], state: EditorState): Option[] {
  const pos = cursor(state) ?? 0;
  const options: (Option & { order: number })[] = [];
  const sections: CompletionSection[] = [];
  active.forEach((a, source) => {
    const result = a.result;
    if (!result) return;
    const query = state.doc.textBetween(Math.min(result.queryFrom ?? result.from, pos), pos, "\n", "￼");
    result.options.forEach((completion: Completion, index) => {
      let score: number;
      let ranges: Option["match"] = [];
      if (result.filter === false) score = 1e9 - index;
      else {
        const found = match(completion.label, query);
        const word = found ? null : (completion.keywords ?? []).map((k) => match(k, query)).find(Boolean);
        if (!found && !word) return;
        score = found ? found.score : word!.score - 500;
        ranges = found?.ranges ?? [];
      }
      score += (completion.boost ?? 0) * 10;
      const s = completion.section;
      const section = s === undefined ? null : typeof s === "string" ? (sections.find((x) => x.name === s) ?? { name: s }) : s;
      if (section && !sections.some((x) => x.name === section.name)) sections.push(section);
      options.push({ completion, match: ranges, section, score, source, order: options.length });
    });
  });
  const ranked = [...sections].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || sections.indexOf(a) - sections.indexOf(b));
  const rank = (o: Option) => (o.section ? ranked.findIndex((s) => s.name === o.section!.name) : -1);
  return options.sort((a, b) => rank(a) - rank(b) || b.score - a.score || a.order - b.order).map(({ order: _, ...o }) => o);
}

function buildOpen(active: readonly Active[], state: EditorState, previous: Open | null): Open | null {
  const isPending = active.some((a) => a.state === PENDING);
  const shown = active.filter((a) => a.result);
  if (!shown.length && !isPending) return null;
  const options = sortOptions(active, state);
  const first = shown.map((a) => a.result!).sort((a, b) => a.from - b.from)[0];
  const queryFrom = first ? (first.queryFrom ?? first.from) : (previous?.queryFrom ?? null);
  const length = queryFrom === null ? 0 : Math.max(0, (cursor(state) ?? queryFrom) - queryFrom);
  const matched = options.length ? length : (previous?.matched ?? 0);
  if (!options.length && !isPending) {
    // How many characters past the last match the list stays open: some, or any.
    const keeps = shown.map((a) => a.result!.keepEmpty).filter((k) => k !== undefined && k !== false);
    if (!keeps.length || length - matched > Math.max(...keeps.map((k) => (k === true ? Infinity : (k as number))))) return null;
  }
  // Waiting for a source that has said nothing yet: show "searching" only if it was asked for, or something was showing.
  if (!shown.length && !previous && !active.some((a) => a.state === PENDING && a.explicit)) return null;
  const closeOption = shown.some((a) => a.result!.closeOption);
  let selected = options.length || closeOption ? 0 : -1;
  if (previous && previous.selected >= 0) {
    const was = previous.options[previous.selected]?.completion;
    const at = options.findIndex((o) => o.completion === was);
    if (at >= 0) selected = at;
  }
  return {
    options,
    selected,
    pending: isPending,
    from: first ? first.from : (previous?.from ?? null),
    queryFrom,
    placeholder: shown.map((a) => a.result!.placeholder).find(Boolean),
    closeOption,
    matched,
  };
}

/** Options for `autocomplete` and `defineAutocomplete`. */
export interface AutocompleteOptions {
  /** Where completions come from: tried in order, every one shown, grouped by section. */
  // biome-ignore lint/suspicious/noExplicitAny: each source has its own completion type.
  sources: readonly CompletionSource<any>[];
  /** Ask the sources as you type. Otherwise only ⌃Space (or `startCompletion()`) does. Default true. */
  activateOnTyping?: boolean;
  /** Close the list when the text loses focus. Default true. */
  closeOnBlur?: boolean;
}

/** The plugin, for an editor not built with `@editor-components/core`. Give its keys priority over Enter's. */
export function autocomplete({ sources, activateOnTyping = true, closeOnBlur = true }: AutocompleteOptions): Plugin<AutocompleteState> {
  const options = { sources, activateOnTyping, closeOnBlur };
  return autocompletePlugin(() => options);
}

/** The plugin, reading its sources and options from each state (from facets, in an editor built with core). */
export function autocompletePlugin(read: (state: EditorState) => Required<AutocompleteOptions>): Plugin<AutocompleteState> {
  return new Plugin<AutocompleteState>({
    key,
    state: {
      init: (_, state) => ({
        active: read(state).sources.map(() => inactive),
        open: null,
        dismissed: null,
        held: null,
        id: `autocomplete-${Math.random().toString(36).slice(2, 8)}`,
      }),
      apply(tr, value, before, state) {
        const metas = tr.getMeta(key) as Meta | Meta[] | undefined;
        const meta = Array.isArray(metas) ? undefined : metas;
        const kind = changeKind(tr, before);
        const { sources, activateOnTyping } = read(state);
        // Another set of sources (the editor was reconfigured): start each one afresh.
        if (value.active.length !== sources.length) value = { ...value, active: sources.map(() => inactive), open: null };
        let active = value.active.map((a) => updateActive(a, kind, tr, state, activateOnTyping));
        let dismissed = value.dismissed === null || kind === "other" ? null : tr.mapping.map(value.dismissed, -1);
        // The cursor back at the range's start (the trigger deleted) or before it has left the word.
        if (dismissed !== null && (cursor(state) ?? -1) <= dismissed) dismissed = null;
        // A held key is for the text it was pressed on: an edit, a move or a closed list lets it go.
        let held = kind === "none" || kind === "mapped" ? value.held : null;
        let selected: number | null = null;
        if (meta?.type === "hold") held = meta.event;
        else if (meta?.type === "start") {
          active = active.map(() => pending(true));
          dismissed = null;
        } else if (meta?.type === "close") {
          if (meta.dismiss) dismissed = value.open?.from ?? null;
          active = active.map(() => inactive);
          held = null;
        } else if (meta?.type === "select") selected = meta.index;
        else
          for (const m of [metas ?? []].flat()) {
            if (m.type === "running") active = active.map((a, i) => (i === m.source ? { ...a, query: m.query, maps: [] } : a));
            else if (m.type === "answer") {
              const a = active[m.source]!;
              if (a.state !== PENDING || a.query !== m.query) continue;
              let result = m.result;
              if (result && a.maps.length) result = mapResult(result, { map: (pos, assoc) => a.maps.reduce((p, mp) => mp.map(p, assoc), pos) });
              if (result && dismissed !== null && result.from === dismissed) result = null;
              const pos = cursor(state);
              active = [...active];
              if (!result || !stillIn(result, pos)) active[m.source] = inactive;
              else if (a.maps.length && !valid(result, state, pos!)) active[m.source] = { ...pending(a.explicit, result), query: null };
              else active[m.source] = { state: RESULT, explicit: a.explicit, result, query: null, maps: [] };
            }
          }
        const changed = active.some((a, i) => a !== value.active[i]);
        let open = changed ? buildOpen(active, state, value.open) : value.open;
        if (open && !changed && tr.docChanged) open = buildOpen(active, state, value.open);
        if (open && selected !== null && selected >= 0 && selected < open.options.length + (open.closeOption ? 1 : 0)) open = { ...open, selected };
        if (!changed && open === value.open && dismissed === value.dismissed && held === value.held) return value;
        return { ...value, active, open, dismissed, held };
      },
    },
    appendTransaction(_trs, _old, state) {
      const value = key.getState(state)!;
      // Every source waiting to be asked, in one transaction: ProseMirror doesn't show a plugin its own appended one.
      const { sources } = read(state);
      const metas: Meta[] = [];
      value.active.forEach((a, source) => {
        if (a.state !== PENDING || a.query) return;
        const context = new CompletionContext(state, cursor(state) ?? state.selection.head, a.explicit);
        const answer = sources[source]!(context);
        if (answer && typeof (answer as Promise<unknown>).then === "function") {
          const query: Running = { context, promise: Promise.resolve(answer as Promise<CompletionResult | null>) };
          metas.push({ type: "running", source, query });
        } else metas.push({ type: "answer", source, query: null, result: answer as CompletionResult | null });
      });
      return metas.length ? state.tr.setMeta(key, metas) : null;
    },
    view(view) {
      // The queries in flight, per editor rather than per plugin view: reconfiguring the editor remakes
      // its plugin views, and the queries carry over to the new ones.
      const queries = inFlight.get(view) ?? new Set<Running>();
      inFlight.set(view, queries);
      /** Abort what the state no longer asks: everything, once the editor is gone or has no autocomplete. */
      const drop = () => {
        const value = view.isDestroyed ? undefined : key.getState(view.state);
        const current = new Set(value?.active.map((a) => a.query).filter(Boolean) as Running[]);
        for (const query of queries) {
          if (current.has(query)) continue;
          queries.delete(query);
          const listeners = query.context.abortListeners;
          query.context.abortListeners = null;
          for (const listener of listeners ?? []) listener();
        }
      };
      const watch = () => {
        drop();
        key.getState(view.state)!.active.forEach((a, source) => {
          const query = a.query;
          if (!query || queries.has(query)) return;
          queries.add(query);
          query.promise.then(
            (result) => {
              if (view.isDestroyed || query.context.aborted || !queries.has(query)) return;
              queries.delete(query);
              view.dispatch(view.state.tr.setMeta(key, { type: "answer", source, query, result } satisfies Meta));
              release(view);
            },
            (error) => {
              console.error(error);
              if (view.isDestroyed || query.context.aborted || !queries.has(query)) return;
              queries.delete(query);
              view.dispatch(view.state.tr.setMeta(key, { type: "answer", source, query, result: null } satisfies Meta));
              release(view);
            },
          );
        });
      };
      watch();
      return {
        update: watch,
        // Destroyed for a reconfigure as well as with the editor: which one shows once it is over.
        destroy: () => queueMicrotask(drop),
      };
    },
    props: {
      handleKeyDown(view, event) {
        const value = key.getState(view.state);
        const open = value?.open;
        if (event.isComposing || !value) return false;
        if (event.key === " " && event.ctrlKey && !event.metaKey && !open) return startCompletion()(view.state, view.dispatch, view);
        const accepts = (event.key === "Enter" || event.key === "Tab") && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey;
        // Typed fast, Enter can come before a slow source's first answer, while no list shows yet: it
        // waits for the answer, then picks from the list or, if none opens, goes on to the text.
        if (!open) return accepts && value.active.some((a) => a.state === PENDING) && hold(view, event);
        // A list that ends with a close option is a menu: Home and End stay with it, rather than moving the caret out of the query.
        if ((event.key === "Home" || event.key === "End") && open.closeOption && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey)
          return true;
        switch (event.key) {
          case "ArrowDown":
            return moveCompletionSelection(true)(view.state, view.dispatch, view);
          case "ArrowUp":
            return moveCompletionSelection(false)(view.state, view.dispatch, view);
          case "PageDown":
            return moveCompletionSelection(true, "page")(view.state, view.dispatch, view);
          case "PageUp":
            return moveCompletionSelection(false, "page")(view.state, view.dispatch, view);
          case "Enter":
          case "Tab":
            if (event.shiftKey) return false;
            // While the list is waiting with nothing to pick, Enter waits for it, rather than breaking the line.
            // An empty list kept open (keepEmpty) is dismissed, rather than Enter going on to the text.
            return (
              acceptCompletion()(view.state, view.dispatch, view) ||
              (open.pending && hold(view, event)) ||
              (!open.options.length && closeCompletion()(view.state, view.dispatch, view))
            );
          case "Escape":
            return closeCompletion()(view.state, view.dispatch, view);
        }
        return false;
      },
      handleDOMEvents: {
        blur(view) {
          if (!read(view.state).closeOnBlur) return false;
          setTimeout(() => {
            if (!view.isDestroyed && !view.hasFocus() && key.getState(view.state)?.open)
              view.dispatch(view.state.tr.setMeta(key, { type: "close", dismiss: false } satisfies Meta));
          }, 10);
          return false;
        },
      },
      attributes(state): Record<string, string> {
        const value = key.getState(state);
        if (!value?.open) return {};
        const attrs: Record<string, string> = { "aria-autocomplete": "list", "aria-haspopup": "listbox", "aria-expanded": "true", "aria-controls": value.id };
        if (value.open.selected >= 0) attrs["aria-activedescendant"] = `${value.id}-${value.open.selected}`;
        return attrs;
      },
      decorations(state) {
        const open = key.getState(state)?.open;
        const pos = cursor(state);
        if (!open || open.from === null || pos === null || pos < open.from) return null;
        const decorations: Decoration[] = [];
        // The trigger is its value, so a style can draw `/` as a chip and leave `@` plain.
        if (pos > open.from)
          decorations.push(Decoration.inline(open.from, pos, { "data-autocomplete-query": state.doc.textBetween(open.from, open.from + 1) }));
        if (open.placeholder && open.queryFrom === pos)
          decorations.push(
            Decoration.widget(
              pos,
              () => Object.assign(document.createElement("span"), { textContent: open.placeholder, className: "autocomplete-placeholder" }),
              {
                side: 1,
                key: `placeholder-${open.placeholder}`,
                ignoreSelection: true,
              },
            ),
          );
        return DecorationSet.create(state.doc, decorations);
      },
    },
  });
}

/** Keep Enter or Tab until the sources have answered (`release`). */
function hold(view: EditorView, event: KeyboardEvent): true {
  view.dispatch(view.state.tr.setMeta(key, { type: "hold", event } satisfies Meta));
  return true;
}

/** Once no source is answering, act on a held key: pick from the list, dismiss an empty one, or let the key go on to the text. */
function release(view: EditorView) {
  const value = key.getState(view.state);
  const event = value?.held;
  if (!event || value.active.some((a) => a.state === PENDING)) return;
  view.dispatch(view.state.tr.setMeta(key, { type: "hold", event: null } satisfies Meta));
  if (value.open?.options.length) acceptCompletion()(view.state, view.dispatch, view);
  else if (value.open) closeCompletion()(view.state, view.dispatch, view);
  else view.someProp("handleKeyDown", (f) => f(view, event));
}

/** Open the list where the cursor is, asking every source: ⌃Space. */
export const startCompletion = (): Command => (state, dispatch) => {
  if (!key.getState(state)) return false;
  dispatch?.(state.tr.setMeta(key, { type: "start" } satisfies Meta));
  return true;
};

/** Close the list, and keep it closed while you go on typing the same word: Escape. */
export const closeCompletion = (): Command => (state, dispatch) => {
  if (!key.getState(state)?.open) return false;
  dispatch?.(state.tr.setMeta(key, { type: "close", dismiss: true } satisfies Meta));
  return true;
};

/** Move the highlight by one option, or by a page; it wraps from the last to the first, through the close option where the list has one. */
export function moveCompletionSelection(forward: boolean, by: "option" | "page" = "option"): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    if (!open) return false;
    const count = open.options.length + (open.closeOption ? 1 : 0);
    if (!count) return true;
    const step = by === "page" ? 8 : 1;
    let index = open.selected + (forward ? step : -step);
    if (by === "page") index = Math.max(0, Math.min(count - 1, index));
    else index = (index + count) % count;
    dispatch?.(state.tr.setMeta(key, { type: "select", index } satisfies Meta));
    return true;
  };
}

/** Highlight the option at `index`, as the pointer does. */
export function setSelectedCompletion(index: number): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    if (!open || index < 0 || index >= open.options.length + (open.closeOption ? 1 : 0)) return false;
    if (index !== open.selected) dispatch?.(state.tr.setMeta(key, { type: "select", index } satisfies Meta));
    return true;
  };
}

/** Pick the highlighted option (or the one at `index`): Enter and Tab, or a click. The close option closes the list, as Escape does. */
export function acceptCompletion(index?: number): Command {
  return (state, dispatch, view) => {
    const value = key.getState(state);
    const open = value?.open;
    if (open?.closeOption && (index ?? open.selected) === open.options.length) return closeCompletion()(state, dispatch, view);
    const option = open?.options[index ?? open.selected];
    if (!value || !open || !option || !view) return false;
    if (!dispatch) return true;
    const result = value.active[option.source]?.result;
    if (!result) return false;
    const from = result.from;
    const to = Math.max(cursor(state) ?? from, result.to ?? from);
    view.dispatch(state.tr.setMeta(key, { type: "close", dismiss: false } satisfies Meta));
    const { completion } = option;
    const apply = completion.apply ?? completion.label;
    if (typeof apply === "string") view.dispatch(view.state.tr.insertText(apply, from, to).scrollIntoView());
    else apply(view, completion, from, to);
    return true;
  };
}

/** "active" while the list is open with answers, "pending" while a source is still answering, or null. */
export function completionStatus(state: EditorState): "active" | "pending" | null {
  const open = key.getState(state)?.open;
  return !open ? null : open.pending ? "pending" : "active";
}

/** The open list, or null: its options, the highlighted one, and the range they replace. */
export function openCompletion(state: EditorState): Open | null {
  return key.getState(state)?.open ?? null;
}

/** The options shown, in order. */
export const currentCompletions = (state: EditorState): readonly Option[] => key.getState(state)?.open?.options ?? [];

/** The highlighted completion, or null. */
export function selectedCompletion(state: EditorState): Completion | null {
  const open = key.getState(state)?.open;
  return open && open.selected >= 0 ? (open.options[open.selected]?.completion ?? null) : null;
}

/** The list's element id, which the text's `aria-controls` names; `${id}-${index}` names each option. */
export const completionId = (state: EditorState): string | null => key.getState(state)?.id ?? null;

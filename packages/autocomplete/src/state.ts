import { addEffects, changedMapping, defineEffect, type Effect, effectOf, effectsOf, hasEffect, isEditable } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { AttrStep, ReplaceStep, type StepMap } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { announcerOf, type CompletionAnnouncements, dropAnnouncer } from "./announce";
import { CompletionContext } from "./context";
import { match } from "./match";
import type { Completion, CompletionResult, CompletionSection, CompletionSource, Option } from "./types";

const INACTIVE = 0;
const PENDING = 1;
const RESULT = 2;

/** One request for completions from one source: a new one each time the source is to be asked again. */
type Request = { readonly explicit: boolean };

/** Where one source is: asked nothing, waiting on an answer, or answered. */
interface Active {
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

type Open = AutocompleteState;

/** A key the list holds until its sources answer. */
type HeldKey = "Enter" | "Tab";

/** The list on screen, as `setCompletionList` names it. */
interface List {
  /** The listbox's id, which the text's `aria-controls` names. */
  id: string;
  /** Whether it moves its own highlight and picks with its own keys. */
  ownKeys: boolean;
  /** Its accessible name, which announcements read. */
  label: string | undefined;
}

interface PluginState {
  active: readonly Active[];
  open: Open | null;
  /** Escape closed a list whose range started here: answers starting here are ignored until the cursor leaves the word (back to its start or before). */
  dismissed: number | null;
  /** Enter or Tab pressed while a source was still answering: it acts once the answers are in. */
  held: HeldKey | null;
  /** The list on screen; set by the React parts. */
  list: List | null;
  /** The lists the open submenus opened from, outermost first. */
  outer: readonly Open[];
}

/** A source's answer to a request, made when the document had `at` of the request's `maps`. */
interface Answer {
  source: number;
  request: Request;
  at: number;
  result: CompletionResult | null;
}

/** Ask every source, as ⌃Space does. */
const startEffect = defineEffect<null>();
/** Close the list; with `true`, keep it closed for the rest of the word, as Escape does. */
const closeEffect = defineEffect<boolean>();
/** Highlight the option at an index. */
const highlightEffect = defineEffect<number>();
/** Show the submenu of the option at an index, or go back from one (null). */
const submenuEffect = defineEffect<number | null>();
/** Name the list on screen, or none (null). */
const listEffect = defineEffect<List | null>();
/** Hold a key until the sources answer, or let the held one go (null). */
const holdEffect = defineEffect<HeldKey | null>();
/** Sources' answers to their requests. */
const answerEffect = defineEffect<readonly Answer[]>();

const key = new PluginKey<PluginState>("autocomplete");
const blurTimers = new WeakMap<EditorView, ReturnType<typeof setTimeout>>();

/** A request the plugin view has sent to a source that answers later. */
interface Query {
  request: Request;
  context: CompletionContext;
}

/** Per editor rather than per plugin view: reconfiguring the editor remakes its plugin views, and queries carry over. */
const inFlight = new WeakMap<EditorView, { asked: WeakSet<Request>; queries: Set<Query> }>();
const inactive: Active = { state: INACTIVE, explicit: false, result: null, request: null, maps: [] };
const pending = (explicit: boolean, result: CompletionResult | null = null): Active => ({
  state: PENDING,
  explicit,
  result,
  request: { explicit },
  maps: [],
});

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
  const step = tr.steps.length === 1 ? tr.steps[0] : undefined;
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
function stillIn(result: CompletionResult, pos: number): boolean {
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
        if (found) {
          score = found.score;
          ranges = found.ranges;
        } else if (word) score = word.score - 500;
        else return;
      }
      score += (completion.boost ?? 0) * 10;
      const s = completion.section;
      const section = s === undefined ? null : typeof s === "string" ? (sections.find((x) => x.name === s) ?? { name: s }) : s;
      if (section && !sections.some((x) => x.name === section.name)) sections.push(section);
      options.push({ completion, match: ranges, section, score, source, order: options.length });
    });
  });
  const ranked = [...sections].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || sections.indexOf(a) - sections.indexOf(b));
  const rank = ({ section }: Option) => (section ? ranked.findIndex((s) => s.name === section.name) : -1);
  return options.sort((a, b) => rank(a) - rank(b) || b.score - a.score || a.order - b.order).map(({ order: _, ...o }) => o);
}

function buildOpen(active: readonly Active[], state: EditorState, previous: Open | null): Open | null {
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
function submenuOf(list: Open, index: number): Open | null {
  const parent = list.options[index];
  const submenu = parent?.completion.submenu;
  if (!parent || !submenu?.length) return null;
  const sections: CompletionSection[] = [];
  const options = submenu.map((completion): Option => {
    const s = completion.section;
    const section = s === undefined ? null : typeof s === "string" ? (sections.find((x) => x.name === s) ?? { name: s }) : s;
    if (section && !sections.includes(section)) sections.push(section);
    return { completion, match: [], section, score: 0, source: parent.source };
  });
  return { ...list, options, highlighted: 0, pending: false, closeOption: false, parent, path: [...list.path, index] };
}

/**
 * The list rebuilt, with the submenus `was` had open opened again where the same option is still at
 * the same index: an edit elsewhere keeps them, a new answer from the source goes back to the top.
 */
function reopen(list: Open | null, was: Open | null, outer: readonly Open[]): { open: Open | null; outer: readonly Open[] } {
  const stack: Open[] = [];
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

/** Options for `defineAutocomplete`. */
export interface AutocompleteOptions {
  /** Where completions come from: tried in order, every one shown, grouped by section. More can be added with `completionSources.of`. */
  sources?: readonly CompletionSource[];
  /** Ask the sources as you type. Otherwise only ⌃Space (or `openCompletion()`) does. Default true. */
  activateOnTyping?: boolean;
  /** Close the list when the text loses focus. Default true. */
  closeOnBlur?: boolean;
  /**
   * A menu's keys for submenus: → opens the highlighted option's, and ← or Escape goes back to the
   * list it opened from. Without them, Enter, Tab or a click opens one, ← and → move the caret, and
   * Escape closes the whole list. Default false.
   */
  submenuKeys?: boolean;
  /**
   * What a screen reader hears, from a live region of the editor's own, while a list is on screen:
   * how many options it has as it opens ("12 results", "No results"), and the highlighted one once
   * the highlight rests ("Heading 2, 3 of 12"). False says nothing.
   */
  announce?: CompletionAnnouncements | false;
}

/** The plugin, reading its sources and options from each state (from facets). */
export function autocompletePlugin(read: (state: EditorState) => Required<AutocompleteOptions>): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key,
    state: {
      init: (_, state) => ({
        active: read(state).sources.map(() => inactive),
        open: null,
        dismissed: null,
        held: null,
        list: null,
        outer: [],
      }),
      apply(tr, value, before, state) {
        const kind = changeKind(tr, before);
        const { sources, activateOnTyping } = read(state);
        // Another set of sources (the editor was reconfigured): start each one afresh.
        if (value.active.length !== sources.length) value = { ...value, active: sources.map(() => inactive), open: null };
        let active = value.active.map((a) => updateActive(a, kind, tr, state, activateOnTyping));
        let dismissed = value.dismissed === null || kind === "other" ? null : changedMapping(tr).map(value.dismissed, -1);
        // The cursor back at the range's start (the trigger deleted) or before it has left the word.
        if (dismissed !== null && (cursor(state) ?? -1) <= dismissed) dismissed = null;
        // A held key is for the text it was pressed on: an edit, a move or a closed list lets it go.
        let held = kind === "none" || kind === "mapped" ? value.held : null;
        const hold = effectOf(tr, holdEffect);
        if (hold !== undefined) held = hold;
        const named = effectOf(tr, listEffect);
        const list = named === undefined ? value.list : named;
        if (hasEffect(tr, startEffect)) {
          active = active.map(() => pending(true));
          dismissed = null;
        }
        const close = effectOf(tr, closeEffect);
        if (close !== undefined) {
          if (close) dismissed = value.open?.from ?? null;
          active = active.map(() => inactive);
          held = null;
        }
        const highlighted = effectOf(tr, highlightEffect) ?? null;
        for (const answers of effectsOf(tr, answerEffect))
          for (const answer of answers) {
            const a = active[answer.source];
            if (!a || a.state !== PENDING || a.request !== answer.request) continue;
            // The changes made since the source was asked.
            const since = a.maps.slice(answer.at);
            let result = answer.result;
            if (result && since.length) result = mapResult(result, { map: (pos, assoc) => since.reduce((p, map) => map.map(p, assoc), pos) });
            if (result && dismissed !== null && result.from === dismissed) result = null;
            const pos = cursor(state);
            active = [...active];
            if (!result || pos === null || !stillIn(result, pos)) active[answer.source] = inactive;
            else if (since.length && !valid(result, state, pos)) active[answer.source] = pending(a.explicit, result);
            else active[answer.source] = { state: RESULT, explicit: a.explicit, result, request: null, maps: [] };
          }
        const changed = active.some((a, i) => a !== value.active[i]);
        let { open, outer } = value;
        if (changed || (open && tr.docChanged)) ({ open, outer } = reopen(buildOpen(active, state, outer[0] ?? open), open, outer));
        if (open && highlighted !== null && highlighted >= 0 && highlighted < open.options.length + (open.closeOption ? 1 : 0)) open = { ...open, highlighted };
        const submenu = effectOf(tr, submenuEffect);
        if (open && submenu != null) {
          const sub = submenuOf(open, submenu);
          if (sub) {
            outer = [...outer, { ...open, highlighted: submenu }];
            open = sub;
          }
        } else if (open && submenu === null && outer.length) {
          open = outer[outer.length - 1] ?? null;
          outer = outer.slice(0, -1);
        }
        if (!changed && open === value.open && outer === value.outer && dismissed === value.dismissed && held === value.held && list === value.list)
          return value;
        return { ...value, active, open, outer, dismissed, held, list };
      },
    },
    // The state only says which sources are to be asked; asking them (user code, a fetch) is an
    // effect, so the view does it, as CodeMirror's completion plugin does. A state applied and
    // thrown away (a command asked whether it applies) asks nothing.
    //
    // The view never dispatches while it updates: an update is part of another dispatch, which a
    // host may be rendering (react-prosemirror updates plugin views in a layout effect, where a
    // dispatch would flush a render inside its own). It notes that a query is due and asks in a
    // microtask, after that dispatch and before the browser paints, so a list from a source that
    // answers at once shows in the same frame as the key that opened it. An answer to a request
    // the state has since dropped is ignored when it is applied.
    view(view) {
      const flight = inFlight.get(view) ?? { asked: new WeakSet<Request>(), queries: new Set<Query>() };
      inFlight.set(view, flight);
      const { asked, queries } = flight;
      let due = false;
      let destroyed = false;
      /** Abort what the state no longer asks: everything, once the editor is gone or has no autocomplete. */
      const drop = () => {
        const value = view.isDestroyed ? undefined : key.getState(view.state);
        const current = new Set(value?.active.map((a) => a.request));
        for (const query of queries) {
          if (current.has(query.request)) continue;
          queries.delete(query);
          const listeners = query.context.abortListeners;
          query.context.abortListeners = null;
          for (const listener of listeners ?? []) listener();
        }
      };
      const answered = (query: Query | null, answers: Answer[]) => {
        if (query) {
          if (view.isDestroyed || query.context.aborted || !queries.has(query)) return;
          queries.delete(query);
        }
        view.dispatch(addEffects(view.state.tr, answerEffect.of(answers)));
        release(view);
      };
      /** Ask every source the state waits on that hasn't been asked: those that answer now, in one transaction. */
      const ask = () => {
        drop();
        const value = key.getState(view.state);
        if (!value) return;
        const { state } = view;
        const { sources } = read(state);
        const now: Answer[] = [];
        value.active.forEach((a, source) => {
          const { request } = a;
          const ask = sources[source];
          if (a.state !== PENDING || !request || !ask || asked.has(request)) return;
          asked.add(request);
          const context = new CompletionContext(state, cursor(state) ?? state.selection.head, a.explicit);
          const at = a.maps.length;
          const answer = ask(context);
          if (!isPromise(answer)) {
            now.push({ source, request, at, result: answer });
            return;
          }
          const query: Query = { request, context };
          queries.add(query);
          answer.then(
            (result) => answered(query, [{ source, request, at, result }]),
            (error) => {
              console.error(error);
              answered(query, [{ source, request, at, result: null }]);
            },
          );
        });
        if (now.length) answered(null, now);
      };
      /** Abort what the state dropped now; ask what it waits on once the current dispatch is over. */
      const update = () => {
        drop();
        const value = key.getState(view.state);
        if (due || !value?.active.some((a) => a.state === PENDING && a.request && !asked.has(a.request))) return;
        due = true;
        queueMicrotask(() => {
          due = false;
          if (!destroyed && !view.isDestroyed) ask();
        });
      };
      /** Say what changed in the list on screen. */
      const announce = () => {
        const say = read(view.state).announce;
        const value = key.getState(view.state);
        if (say) announcerOf(view).update(value?.list && value.open ? { label: value.list.label, state: value.open } : null, say);
      };
      const changed = () => {
        update();
        announce();
      };
      changed();
      return {
        update: changed,
        // Destroyed for a reconfigure as well as with the editor: which one shows once it is over.
        destroy: () => {
          destroyed = true;
          clearTimeout(blurTimers.get(view));
          queueMicrotask(() => {
            drop();
            dropAnnouncer(view);
          });
        },
      };
    },
    props: {
      handleKeyDown(view, event) {
        const value = key.getState(view.state);
        const open = value?.open;
        if (event.isComposing || !value) return false;
        if (event.key === " " && event.ctrlKey && !event.metaKey && !open) return openCompletion()(view.state, view.dispatch, view);
        const plain = !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey;
        const accepts: HeldKey | null = plain && (event.key === "Enter" || event.key === "Tab") ? event.key : null;
        // Typed fast, Enter can come before a slow source's first answer, while no list shows yet: it
        // waits for the answer, then picks from the list or, if none opens, goes on to the text.
        // A list that takes its own keys gets them from the editor's DOM, so Enter is never held for the plugin to pick.
        const owned = !!value.list?.ownKeys;
        if (!open) return !!accepts && !owned && value.active.some((a) => a.state === PENDING) && hold(view, accepts);
        // A list that ends with a close option is a menu: Home and End stay with it, rather than moving the caret out of the query.
        if ((event.key === "Home" || event.key === "End") && open.closeOption && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey)
          return true;
        // A list that takes its own keys has them from the editor's DOM; the editor's own bindings
        // (Enter that sends or splits a block) are kept from them, and the plugin does nothing.
        switch (event.key) {
          case "ArrowDown":
            return owned || moveCompletionHighlight(1)(view.state, view.dispatch, view);
          case "ArrowUp":
            return owned || moveCompletionHighlight(-1)(view.state, view.dispatch, view);
          case "PageDown":
            return owned || moveCompletionHighlight(1, "page")(view.state, view.dispatch, view);
          case "PageUp":
            return owned || moveCompletionHighlight(-1, "page")(view.state, view.dispatch, view);
          case "Enter":
          case "Tab":
            if (event.shiftKey) return false;
            if (owned) return true;
            // While the list is waiting with nothing to pick, Enter waits for it, rather than breaking the line.
            // An empty list kept open (keepEmpty) is dismissed, rather than Enter going on to the text.
            return (
              acceptCompletion()(view.state, view.dispatch, view) ||
              (open.pending && hold(view, event.key)) ||
              (!open.options.length && closeCompletion()(view.state, view.dispatch, view))
            );
          case "ArrowRight":
            return !owned && plain && read(view.state).submenuKeys && openCompletionSubmenu()(view.state, view.dispatch, view);
          case "ArrowLeft":
            return !owned && plain && read(view.state).submenuKeys && closeCompletionSubmenu()(view.state, view.dispatch, view);
          case "Escape":
            return (
              (read(view.state).submenuKeys && closeCompletionSubmenu()(view.state, view.dispatch, view)) || closeCompletion()(view.state, view.dispatch, view)
            );
        }
        return false;
      },
      handleDOMEvents: {
        blur(view) {
          if (!read(view.state).closeOnBlur) return false;
          // Focus may be passing to the list itself; look once it has settled.
          clearTimeout(blurTimers.get(view));
          blurTimers.set(
            view,
            setTimeout(() => {
              if (!view.isDestroyed && !view.hasFocus() && key.getState(view.state)?.open) view.dispatch(addEffects(view.state.tr, closeEffect.of(false)));
            }, 10),
          );
          return false;
        },
      },
      attributes(state): Record<string, string> {
        const value = key.getState(state);
        // Only while a list is on screen to point at. The text stays a textbox, which takes neither
        // `aria-expanded` nor `aria-haspopup`, and its role never changes under the caret.
        if (!value?.open || !value.list) return {};
        const attrs: Record<string, string> = { "aria-autocomplete": "list" };
        // A list that takes its own keys names itself and its active option.
        if (!value.list.ownKeys) {
          attrs["aria-controls"] = value.list.id;
          if (value.open.highlighted >= 0) attrs["aria-activedescendant"] = completionOptionId(value.list.id, value.open, value.open.highlighted);
        }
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

const isPromise = <T>(value: T | Promise<T>): value is Promise<T> =>
  typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";

/** Keep Enter or Tab until the sources have answered (`release`). */
function hold(view: EditorView, pressed: HeldKey): true {
  view.dispatch(addEffects(view.state.tr, holdEffect.of(pressed)));
  return true;
}

/** Once no source is answering, act on a held key: pick from the list, dismiss an empty one, or press the key in the text. */
function release(view: EditorView) {
  const value = key.getState(view.state);
  const held = value?.held;
  if (!held || value.active.some((a) => a.state === PENDING)) return;
  view.dispatch(addEffects(view.state.tr, holdEffect.of(null)));
  if (value.open?.options.length) acceptCompletion()(view.state, view.dispatch, view);
  else if (value.open) closeCompletion()(view.state, view.dispatch, view);
  else view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: held })));
}

/** A transaction that changes only the list, kept out of history. */
const ui = <T>(state: EditorState, effect: Effect<T>) => addEffects(state.tr, effect).setMeta("addToHistory", false);

/** Options for `openCompletion`. */
export interface OpenCompletionOptions {
  /**
   * Text to type first, as a button that opens a menu does: `"/"`, `"@"`, `"+"`. It goes in at the
   * cursor, after a space where the cursor follows a word, as one undo step, and the sources answer
   * it as they answer typing it, so which menu opens is theirs to say.
   */
  trigger?: string;
}

/**
 * Open the list where the cursor is, asking every source: ⌃Space. With a `trigger`, type it first:
 * `openCompletion({ trigger: "/" })` opens the `/` menu from a button. Applies with
 * `defineAutocomplete`, and with a trigger, where the editor can edit.
 */
export const openCompletion =
  ({ trigger }: OpenCompletionOptions = {}): Command =>
  (state, dispatch) => {
    if (!key.getState(state)) return false;
    if (!trigger) {
      dispatch?.(ui(state, startEffect.of(null)));
      return true;
    }
    if (!isEditable(state)) return false;
    if (dispatch) {
      const before = state.selection.$from.nodeBefore?.text?.slice(-1);
      const text = before && !/\s/.test(before) ? ` ${trigger}` : trigger;
      dispatch(addEffects(state.tr.insertText(text), startEffect.of(null)).scrollIntoView());
    }
    return true;
  };

/** Close the list, and keep it closed while you go on typing the same word: Escape. */
export const closeCompletion = (): Command => (state, dispatch) => {
  if (!key.getState(state)?.open) return false;
  dispatch?.(ui(state, closeEffect.of(true)));
  return true;
};

/**
 * Move the highlight by one option, or by a page, down (1) or up (-1). By one, it wraps from the
 * last to the first, through the close option where the list has one.
 */
export function moveCompletionHighlight(dir: -1 | 1, by: "option" | "page" = "option"): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    if (!open) return false;
    const count = open.options.length + (open.closeOption ? 1 : 0);
    if (!count) return true;
    let index = open.highlighted + dir * (by === "page" ? 8 : 1);
    index = by === "page" ? Math.max(0, Math.min(count - 1, index)) : (index + count) % count;
    dispatch?.(ui(state, highlightEffect.of(index)));
    return true;
  };
}

/** Highlight the option at `index`, as the pointer does. */
export function highlightCompletion(index: number): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    if (!open || index < 0 || index >= open.options.length + (open.closeOption ? 1 : 0)) return false;
    if (index !== open.highlighted) dispatch?.(ui(state, highlightEffect.of(index)));
    return true;
  };
}

/**
 * Pick the highlighted option, or the one at `index`: Enter and Tab, or a click. The close option
 * closes the list, as Escape does. A completion whose `apply` is a function needs the view, and
 * fails without one.
 */
export function acceptCompletion(index?: number): Command {
  return (state, dispatch, view) => {
    const value = key.getState(state);
    const open = value?.open;
    if (!value || !open) return false;
    const at = index ?? open.highlighted;
    if (open.closeOption && at === open.options.length) return closeCompletion()(state, dispatch, view);
    const option = open.options[at];
    const result = option && value.active[option.source]?.result;
    if (!option || !result) return false;
    const { completion } = option;
    if (completion.submenu?.length) return openCompletionSubmenu(at)(state, dispatch, view);
    const apply = completion.apply ?? completion.label;
    if (typeof apply !== "string" && !view) return false;
    if (!dispatch) return true;
    const from = result.from;
    const to = Math.max(cursor(state) ?? from, result.to ?? from);
    const tr = addEffects(state.tr, closeEffect.of(false));
    if (typeof apply === "string") dispatch(tr.insertText(apply, from, to).scrollIntoView());
    else if (view) {
      dispatch(tr.setMeta("addToHistory", false));
      apply(view, completion, from, to);
    }
    return true;
  };
}

/**
 * Show the submenu of the highlighted option, or the one at `index`, in the list's place: Enter,
 * Tab or a click on an option with a `submenu`, and → with `submenuKeys`.
 */
export function openCompletionSubmenu(index?: number): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    const at = index ?? open?.highlighted ?? -1;
    if (!open?.options[at]?.completion.submenu?.length) return false;
    dispatch?.(ui(state, submenuEffect.of(at)));
    return true;
  };
}

/** Go back from a submenu to the list it opened from, its option highlighted: ← and Escape with `submenuKeys`. */
export const closeCompletionSubmenu = (): Command => (state, dispatch) => {
  if (!key.getState(state)?.outer.length) return false;
  dispatch?.(ui(state, submenuEffect.of(null)));
  return true;
};

/**
 * The id of the option at `index` in `list`, in the listbox `id`: `${id}-${index}`, with the
 * indexes of the open submenus' options before it (`${id}-3-0`), so each list's options have their own.
 */
export const completionOptionId = (id: string, list: Pick<AutocompleteState, "path">, index: number) => [id, ...list.path, index].join("-");

/** The open list, or null while it is closed: its options, the highlighted one, and the range they replace. */
export function autocompleteOf(state: EditorState): AutocompleteState | null {
  return key.getState(state)?.open ?? null;
}

/** Options for `setCompletionList`. */
export interface CompletionListOptions {
  /** Only while this is still the list's id: a list going away leaves one that came after it. */
  ifCurrent?: string;
  /**
   * The list moves its own highlight and picks with its own keys, as a grid does, listening for
   * them on the editor's DOM (emoji-components' `keyboardTarget`). While it is named and open, the
   * plugin leaves it ↑ ↓, Page Up and Down, Enter and Tab, and keeps them from the editor's other
   * bindings, so Enter neither sends nor splits a block. Escape and closing stay with the plugin.
   * The list sets the text's `aria-controls` and `aria-activedescendant` itself, and picks with
   * `acceptCompletion(index)` or a command of its own.
   */
  ownKeys?: boolean;
  /** The listbox's accessible name, its `aria-label`, for announcements to say: "Blocks, 12 results". */
  label?: string;
}

/**
 * Name the listbox on screen, for the text's `aria-controls` and `aria-activedescendant`
 * (`${id}-${index}` names each option), or null when it goes. `Autocomplete.List` does this; a
 * list of your own calls it.
 */
export const setCompletionList =
  (id: string | null, { ifCurrent, ownKeys = false, label }: CompletionListOptions = {}): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    if (!value || (ifCurrent !== undefined && value.list?.id !== ifCurrent)) return false;
    dispatch?.(ui(state, listEffect.of(id === null ? null : { id, ownKeys, label })));
    return true;
  };

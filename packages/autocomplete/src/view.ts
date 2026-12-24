import {
  announcement,
  attributesOf,
  setAttributes,
  StateEffect,
  phrase,
  ViewPlugin,
  Command,
  Prec,
  mode,
  editorError,
  skipHistory,
  arrowIsForward,
  isComposing,
  type Extension,
  union,
  type ChangeSource,
  markSource,
  tellChange,
} from "@editor-components/core";
import { type PluginView, type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { type EditorView, Decoration, DecorationSet } from "prosemirror-view";
import { CompletionContext, type CompletionOption } from "./completion";
import {
  cursor,
  PENDING,
  type Request,
  type Answer,
  answerEffect,
  closeEffect,
  holdEffect,
  key,
  applyAutocomplete,
  initAutocomplete,
  type PluginState,
  highlightEffect,
  pickedEffect,
  appliedEffect,
  listEffect,
  listGoneEffect,
  startEffect,
  submenuEffect,
  type ResolvedAutocompletionOptions,
  autocompleteConfig,
  autocompleteListener,
  queryOf,
  restoreEffect,
} from "./state";

/** What a screen reader hears as a list opens, and as typing changes how many options it has: "Blocks, 12 results", "No results". */
function countText(state: EditorState, count: number, label: string | undefined): string {
  if (label)
    return count === 0
      ? phrase(state, "$1, no results", label)
      : count === 1
        ? phrase(state, "$1, 1 result", label)
        : phrase(state, "$1, $2 results", label, count);
  return count === 0 ? phrase(state, "No results") : count === 1 ? phrase(state, "1 result") : phrase(state, "$1 results", count);
}

/** What a screen reader hears as the highlight comes to rest on an option: "Heading 2, 3 of 12". */
const optionText = (state: EditorState, option: CompletionOption, index: number, count: number) =>
  phrase(state, "$1, $2 of $3", option.completion.displayLabel ?? option.completion.label, index + 1, count);

/** What is said of a list: a new count, name or submenu is said as a count, a new highlight as an option. */
interface Heard {
  label: string | undefined;
  count: number;
  path: string;
  highlighted: number;
}

/** What a screen reader has of the list `state` shows, or null while none shows; undefined while a source still answers with nothing to show. */
function heardOf(state: EditorState): Heard | null | undefined {
  const value = key.getState(state);
  const open = value?.list && value.open;
  if (!value?.list || !open) return null;
  if (open.pending && !open.options.length) return undefined;
  return { label: value.list.label, count: open.options.length, path: open.path.join("-"), highlighted: open.highlighted };
}

/** Whether the sources' answers still stand in `state` with none of their options matching: the list closed on the query, not on Escape, a pick or the cursor leaving. */
const matchesNothing = (state: EditorState) => {
  const value = key.getState(state);
  return !value?.open && !!value?.active.some((a) => a.result);
};

/**
 * What a screen reader hears of the list (`announcement`): the text keeps focus, and
 * `aria-activedescendant` on a contenteditable is followed unreliably, so the list says how many
 * options it has and which one is highlighted, in the words of the editor's `phrases`, once the
 * highlight rests. A query that matches nothing says so, whether or not the list stays open for it
 * (`keepEmpty`); a list that closes for any other reason goes quiet. A source still answering with
 * nothing to show yet says nothing, rather than "No results", until it answers.
 */
export const announceList = announcement.of((before, after) => {
  const heard = heardOf(after);
  if (heard === undefined) return null;
  const was = heardOf(before) ?? null;
  if (!heard) return !was ? null : matchesNothing(after) ? countText(after, 0, was.label) : "";
  const open = key.getState(after)?.open;
  const option = open?.options[heard.highlighted];
  if (!was || was.label !== heard.label || was.count !== heard.count || was.path !== heard.path) return countText(after, heard.count, heard.label);
  if (was.highlighted !== heard.highlighted && option) return optionText(after, option, heard.highlighted, heard.count);
  return null;
});

const ui = <T>(state: EditorState, effect: StateEffect<T>) => skipHistory(StateEffect.add(state.tr, effect));

/** Open the list at the cursor (Ctrl-Space). Not in an editor that can't be edited: choosing an option would edit it. */
export const openCompletion: Command = (state, dispatch) => {
  if (!key.getState(state) || !mode.isEditable(state)) return false;
  dispatch?.(ui(state, startEffect.of(null)));
  return true;
};

export const openCompletionWith =
  (trigger: string): Command =>
  (state, dispatch) => {
    if (!key.getState(state) || !mode.isEditable(state)) return false;
    if (dispatch) {
      // An inline node before it (a mention) counts as a word, as its placeholder character does to `trigger`.
      const { $from } = state.selection;
      const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 1), $from.parentOffset, undefined, "\ufffc");
      const text = before && !/\s/.test(before) ? ` ${trigger}` : trigger;
      dispatch(StateEffect.add(state.tr.insertText(text), startEffect.of(null)).scrollIntoView());
    }
    return true;
  };

/** Close the list, and keep it closed while you go on typing the same word: Escape. */
export const closeCompletion: Command = (state, dispatch) => {
  if (!key.getState(state)?.open) return false;
  dispatch?.(ui(state, closeEffect.of(true)));
  return true;
};

/**
 * Move the highlight by one option, a row or a page, down (1) or up (-1). By one, it wraps from the
 * last to the first, through the close option where the list has one; a row is one option in a
 * list, and a grid's (`autocompletion.setList`'s `columns`) stops at its edges, as a page does.
 */
function moveCompletionHighlight(dir: -1 | 1, by: "option" | "row" | "page" = "option"): Command {
  return (state, dispatch) => {
    const value = key.getState(state);
    const open = value?.open;
    if (!open) return false;
    const count = open.options.length + (open.closeOption ? 1 : 0);
    if (!count) return true;
    const columns = by === "row" ? (value.list?.columns ?? 1) : 1;
    const step = by === "page" ? 8 : columns;
    let index = open.highlighted + dir * step;
    index = step > 1 ? Math.max(0, Math.min(count - 1, index)) : (index + count) % count;
    dispatch?.(ui(state, highlightEffect.of(index)));
    return true;
  };
}

/** `tr`, marked as made from `source` where there is one. */
const from = (tr: Transaction, source: ChangeSource | undefined) => (source ? markSource(tr, source) : tr);

/**
 * Highlight the option at `index`, as the pointer does; `source` says why. A person's move onto the
 * option already highlighted still counts as moving it (`moved`), for a preview that waits for one.
 */
export function highlightCompletion(index: number, source?: ChangeSource): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    if (!open || index < 0 || index >= open.options.length + (open.closeOption ? 1 : 0)) return false;
    const person = source?.reason === "pointer" || source?.reason === "keyboard";
    if (index !== open.highlighted || (person && !open.moved)) dispatch?.(from(ui(state, highlightEffect.of(index)), source));
    return true;
  };
}

/**
 * Pick the highlighted option: Enter and Tab. The close option closes the list, as Escape does. A
 * completion whose `apply` is a function needs the view, and fails without one.
 */
export const acceptCompletion: Command = pick(null);

/** Pick the option at `index`, as a click does; `source` says why. */
export const acceptCompletionAt = (index: number, source?: ChangeSource): Command => {
  const command = pick(index);
  return source ? (state, dispatch, view) => command(state, dispatch && ((tr) => dispatch(markSource(tr, source))), view) : command;
};

function pick(index: number | null): Command {
  return (state, dispatch, view) => {
    const value = key.getState(state);
    const open = value?.open;
    if (!value || !open) return false;
    const at = index ?? open.highlighted;
    if (open.closeOption && at === open.options.length) return closeCompletion(state, dispatch, view);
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
    const tr = StateEffect.add(state.tr, closeEffect.of(false));
    if (typeof apply === "string") dispatch(StateEffect.add(tr, appliedEffect.of(true)).insertText(apply, from, to).scrollIntoView());
    else if (view) {
      dispatch(skipHistory(StateEffect.add(tr, pickedEffect.of(true))));
      apply(view, completion, from, to);
      // An apply that dispatched nothing (it opened a dialog): the next keystroke is typing again.
      if (key.getState(view.state)?.picked) view.dispatch(skipHistory(view.state.tr));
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
export const closeCompletionSubmenu: Command = (state, dispatch) => {
  if (!key.getState(state)?.outer.length) return false;
  dispatch?.(ui(state, submenuEffect.of(null)));
  return true;
};

/** The DOM id of the option at `index` in the list at `path` (its `path`), in the menu `id` names. */
export const completionOptionId = (id: string, path: readonly number[], index: number) => [id, ...path, index].join("-");

/** Options for `autocompletion.setList`. */
export interface CompletionListOptions {
  /**
   * With a null id, the list of this id goes, wherever it is: one mounted after it stays on screen,
   * and when it was the one on screen, the list mounted before it comes back.
   */
  ifCurrent?: string | undefined;
  /**
   * Whether the list takes ↑ ↓, Page Up and Down, Enter and Tab itself, listening on the editor's
   * DOM as a grid does; it then sets the text's `aria-controls` and `aria-activedescendant` and
   * picks with `autocompletion.acceptAt(index)`.
   */
  ownKeys?: boolean | undefined;
  /** The listbox's accessible name, its `aria-label`, for announcements to say: "Blocks, 12 results". */
  label?: string | undefined;
  /**
   * How many options a row holds, for a list laid out as a grid (emoji, 12 to a row): ↑ and ↓ then
   * move a row, ← and → an option. 1, a list, by default.
   */
  columns?: number | undefined;
}

/**
 * Name the listbox on screen, for the text's `aria-controls` and `aria-activedescendant`
 * (`${id}-${index}` names each option), or null when it goes, bringing back the one it was
 * mounted over. `Autocomplete.List` does this; a list of your own calls it.
 */
export const setCompletionList =
  (id: string | null, { ifCurrent, ownKeys = false, label, columns = 1 }: CompletionListOptions = {}): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    if (!value) return false;
    if (id !== null) dispatch?.(ui(state, listEffect.of({ id, ownKeys, label, columns })));
    else if (ifCurrent === undefined ? value.list : value.list?.id === ifCurrent || value.under.some((l) => l.id === ifCurrent))
      dispatch?.(ui(state, listGoneEffect.of(ifCurrent ?? null)));
    else return false;
    return true;
  };

/** A request sent to a source that answers later. */
interface Query {
  request: Request;
  context: CompletionContext;
}

/**
 * An editor's completions: it asks the sources the state waits on, takes in their answers, says
 * what the list on screen is, and lets a held key go once they answer. It asks in a microtask, never while the view updates.
 */
export class CompletionView implements PluginView {
  private readonly asked = new WeakSet<Request>();
  private readonly queries = new Set<Query>();
  private due = false;
  private blurTimer: ReturnType<typeof setTimeout> | undefined;
  /** The key held (`hold`), the event itself, to press again where no list opens: the view's, not the state's. */
  private held: KeyboardEvent | null = null;

  constructor(private readonly view: EditorView) {
    this.update();
  }

  update(_view?: EditorView, before?: EditorState) {
    if (before) this.tell(before);
    this.drop();
    const value = key.getState(this.view.state);
    if (!this.due && value?.active.some((a) => a.state === PENDING && a.request && !this.asked.has(a.request))) {
      this.due = true;
      queueMicrotask(() => {
        this.due = false;
        if (!this.view.isDestroyed) this.ask();
      });
    }
  }

  /**
   * Tell the listeners what changed since `before`: whether the list is open, its query, its
   * highlight, each with why. When one cancels, the list goes back: to what it was, where the
   * document is as it was, or closed for the word, as Escape closes it, where typing changed it.
   */
  private tell(before: EditorState) {
    const { view } = this;
    const listeners = autocompleteListener.get(view.state);
    const was = key.getState(before);
    const now = key.getState(view.state);
    if (!listeners.length || !was || !now || was.open === now.open || now.source.reason === canceled.reason) return;
    const { source } = now;
    let cancel = false;
    // Opening or closing is one change: the query and the highlight it brings or drops are part of it.
    if (!was.open !== !now.open)
      cancel = tellChange(
        listeners.map((each) => each.onOpenChange),
        !!now.open,
        source,
      );
    else if (was.open && now.open) {
      const query = queryOf(view.state);
      if (query !== queryOf(before))
        cancel = tellChange(
          listeners.map((each) => each.onQueryChange),
          query,
          source,
        );
      if (now.open.highlighted !== was.open.highlighted)
        cancel =
          tellChange(
            listeners.map((each) => each.onHighlightChange),
            now.open.highlighted,
            source,
          ) || cancel;
    }
    if (!cancel) return;
    const { active, open, outer, dismissed } = was;
    const back = before.doc === view.state.doc ? ui(view.state, restoreEffect.of({ active, open, outer, dismissed })) : ui(view.state, closeEffect.of(true));
    view.dispatch(markSource(back, canceled));
  }

  /** The text lost focus: close the list once focus has settled, unless it moved into the list. */
  blurred() {
    clearTimeout(this.blurTimer);
    this.blurTimer = setTimeout(() => {
      const { view } = this;
      if (!view.isDestroyed && !view.hasFocus() && key.getState(view.state)?.open)
        view.dispatch(markSource(skipHistory(StateEffect.add(view.state.tr, closeEffect.of(false))), { reason: "focus-out" }));
    }, 10);
  }

  destroy() {
    clearTimeout(this.blurTimer);
    this.drop(true);
  }

  /** Abort what the state no longer asks, or everything. */
  private drop(all = false) {
    const value = all || this.view.isDestroyed ? undefined : key.getState(this.view.state);
    const current = new Set(value?.active.map((a) => a.request));
    for (const query of this.queries) {
      if (current.has(query.request)) continue;
      this.queries.delete(query);
      const listeners = query.context.abortListeners;
      query.context.abortListeners = null;
      for (const listener of listeners ?? []) listener();
    }
  }

  /**
   * Ask every source the state waits on that hasn't been asked: those that answer now, in one
   * transaction. The sources are the state's own, which its `active` lines up with, not the
   * configuration's, which may have changed since the state last took them in.
   */
  private ask() {
    this.drop();
    const { state } = this.view;
    const value = key.getState(state);
    if (!value) return;
    const now: Answer[] = [];
    value.active.forEach((a, i) => {
      const { request } = a;
      const ask = value.sources[i];
      if (a.state !== PENDING || !request || !ask || this.asked.has(request)) return;
      this.asked.add(request);
      const context = new CompletionContext(state, cursor(state) ?? state.selection.head, a.explicit);
      const at = a.maps.length;
      const answer = ask(context);
      if (!isPromise(answer)) {
        now.push({ request, at, result: answer });
        return;
      }
      const query: Query = { request, context };
      this.queries.add(query);
      answer.then(
        (result) => this.answered(query, [{ request, at, result }]),
        (error) => {
          console.error(editorError("autocomplete/source-failed", "A completion source's answer failed: the menu shows nothing for it.", { cause: error }));
          this.answered(query, [{ request, at, result: null }]);
        },
      );
    });
    if (now.length) this.answered(null, now);
  }

  private answered(query: Query | null, answers: Answer[]) {
    const { view } = this;
    if (query) {
      if (view.isDestroyed || query.context.aborted || !this.queries.has(query)) return;
      this.queries.delete(query);
    }
    const asked = key.getState(view.state)?.asked;
    const tr = skipHistory(StateEffect.add(view.state.tr, answerEffect.of(answers)));
    view.dispatch(asked ? markSource(tr, asked) : tr);
    this.release();
  }

  /** Keep Enter or Tab, the key `event` pressed, until the sources have answered. */
  hold(event: KeyboardEvent): true {
    this.held = event;
    this.view.dispatch(skipHistory(StateEffect.add(this.view.state.tr, holdEffect.of(true))));
    return true;
  }

  /**
   * Once no source is answering, act on a held key: pick from the list, dismiss a list kept open
   * with nothing in it, or, where no list opened, let the key go on to the text, as it would have
   * gone with no source to wait for.
   */
  private release() {
    const { view } = this;
    const value = key.getState(view.state);
    if (!value?.held || value.active.some((a) => a.state === PENDING)) return;
    const event = this.held;
    this.held = null;
    view.dispatch(skipHistory(StateEffect.add(view.state.tr, holdEffect.of(false))));
    if (acceptCompletion(view.state, view.dispatch, view)) return;
    if (key.getState(view.state)?.open || !event) closeCompletion(view.state, view.dispatch, view);
    else view.someProp("handleKeyDown", (f) => f(view, event));
  }
}

/** What a canceled change's undoing is marked with, so the listeners don't hear it as a change of its own. */
const canceled: ChangeSource = { reason: "cancel" };

const isPromise = <T>(value: T | Promise<T>): value is Promise<T> =>
  typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";

/** The open list, or null. */
const openList = (state: EditorState) => key.getState(state)?.open ?? null;

/** A list that takes its own keys gets them from the editor's DOM. */
const ownsKeys = (state: EditorState) => !!key.getState(state)?.list?.ownKeys;

/**
 * Run `command` while a list is open. Over a list that takes its own keys it does nothing, but the
 * key is still taken, so the editor's own bindings (Enter that sends or splits a block) are kept
 * from it.
 */
const whileOpen =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!openList(state) && (ownsKeys(state) || command(state, dispatch, view));

/** Run `command` while a grid is open: a list with more than one option to a row. */
const inGrid =
  (command: Command): Command =>
  (state, dispatch, view) =>
    (key.getState(state)?.list?.columns ?? 1) > 1 && whileOpen(command)(state, dispatch, view);

/** Run `command` while a list is open whose keys are the plugin's, and its options give submenu keys. */
const withSubmenuKeys =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!openList(state) && !ownsKeys(state) && autocompleteConfig.get(state).submenuKeys && command(state, dispatch, view);

/**
 * ← or → over an open list: in a grid, the option on that side; with submenu keys, into the
 * highlighted option's submenu toward the line's end, and back out toward its start. Sides follow
 * the text's direction, so in right-to-left text ← is the next option and opens a submenu.
 */
const sideways =
  (dir: "left" | "right"): Command =>
  (state, dispatch, view) => {
    const forward = arrowIsForward(view, dir, state.selection.head);
    return (
      inGrid(moveCompletionHighlight(forward ? 1 : -1))(state, dispatch, view) ||
      withSubmenuKeys(forward ? openCompletionSubmenu() : closeCompletionSubmenu)(state, dispatch, view)
    );
  };

const command = (name: string, keys: readonly string[], fallback: Command): Command.Named => Command.define({ name, keys, prec: Prec.highest, fallback });

/**
 * The open list's keys, each a named command bound above the editor's own. `open`, `accept` and `close` are also what a button or a part runs: what
 * their keys do besides is a key handler (`keyHandler`), so a click picks as Enter does.
 */
export const completionKeys = {
  open: command("openCompletion", ["Ctrl-Space"], openCompletion),
  next: command("nextCompletion", ["ArrowDown"], whileOpen(moveCompletionHighlight(1, "row"))),
  previous: command("previousCompletion", ["ArrowUp"], whileOpen(moveCompletionHighlight(-1, "row"))),
  left: command("completionLeft", ["ArrowLeft"], sideways("left")),
  right: command("completionRight", ["ArrowRight"], sideways("right")),
  nextPage: command("nextCompletionPage", ["PageDown"], whileOpen(moveCompletionHighlight(1, "page"))),
  previousPage: command("previousCompletionPage", ["PageUp"], whileOpen(moveCompletionHighlight(-1, "page"))),
  accept: command("acceptCompletion", ["Enter", "Tab"], acceptCompletion),
  close: command("closeCompletion", ["Escape"], closeCompletion),
  keepCaret: command("keepCompletionCaret", ["Home", "End"], (state) => !!openList(state)?.closeOption),
} satisfies Record<string, Command.Named>;

/** What the keys of `accept` and `close` do beyond running the command. */
export const completionKeyHandlers: Extension = union(
  // Over a list that takes its own keys, nothing; an empty list kept open (keepEmpty) is dismissed, rather than the key going on to the text.
  completionKeys.accept.keyHandler.of(
    whileOpen(
      (state, dispatch, view) => acceptCompletion(state, dispatch, view) || (!openList(state)?.options.length && closeCompletion(state, dispatch, view)),
    ),
  ),
  // With submenu keys, Escape closes the open submenu first.
  completionKeys.close.keyHandler.of((state, dispatch, view) => autocompleteConfig.get(state).submenuKeys && closeCompletionSubmenu(state, dispatch, view)),
);

/**
 * Enter or Tab pressed on a list that is waiting for a source with nothing yet to pick: held until
 * the answer comes, then it picks from the list, dismisses one kept open empty, or, where no list
 * opens, goes on to the text. Before a list shows, the key is the text's.
 */
function holdPendingKey(view: EditorView, event: KeyboardEvent, hold: (event: KeyboardEvent) => boolean): boolean {
  const value = key.getState(view.state);
  if (isComposing(view, event) || !value?.open || value.list?.ownKeys) return false;
  if (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false;
  const pressed = event.key === "Enter" || event.key === "Tab";
  return pressed && value.open.pending && !acceptCompletion(view.state, undefined, view) && hold(event);
}

/** Whether only whitespace follows `pos` in its textblock; an inline node such as a chip counts as text. */
function endsBlock(state: EditorState, pos: number): boolean {
  const $pos = state.doc.resolve(pos);
  return !$pos.parent.textBetween($pos.parentOffset, $pos.parent.content.size, undefined, "\ufffc").trim();
}

/** The plugin, reading its sources and options from each state (from facets). */
export function autocompletePlugin(read: (state: EditorState) => ResolvedAutocompletionOptions): Plugin<PluginState> {
  const completions = ViewPlugin.define((view) => new CompletionView(view), { name: "completions" });
  return new Plugin<PluginState>({
    key,
    state: {
      init: (_, state) => initAutocomplete(state, read),
      apply: (tr, value, before, state) => applyAutocomplete(tr, value, before, state, read),
    },
    view: completions.view,
    props: {
      handleKeyDown: (view, event) => holdPendingKey(view, event, (held) => !!completions.get(view)?.hold(held)),
      handleDOMEvents: {
        // Focus may be passing to the list itself: the view looks once it has settled.
        blur: (view) => void (read(view.state).closeOnBlur && completions.get(view)?.blurred()),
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
          if (value.open.highlighted >= 0) attrs["aria-activedescendant"] = completionOptionId(value.list.id, value.open.path, value.open.highlighted);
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
        // Only where nothing follows in the block, or the hint would sit against the text after it.
        if (open.placeholder && open.queryFrom === pos && endsBlock(state, pos)) {
          const hint = phrase(state, open.placeholder);
          // A hint, not text: a press goes through it to the text, and it is never selected.
          const widget = (view: EditorView) => {
            const span = Object.assign(view.dom.ownerDocument.createElement("span"), { textContent: hint, className: "autocomplete-placeholder" });
            span.style.cssText = "pointer-events: none; user-select: none";
            setAttributes(span, attributesOf(view.state, "autocomplete-placeholder", view.state.doc));
            return span;
          };
          decorations.push(Decoration.widget(pos, widget, { side: 1, key: `placeholder-${hint}`, ignoreSelection: true }));
        }
        return DecorationSet.create(state.doc, decorations);
      },
    },
  });
}

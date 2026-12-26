import {
  Command,
  type ChangeSource,
  StateEffect,
  plugin,
  Prec,
  type Extension,
  ariaKeyShortcuts,
  contentAttributes,
  changedMapping,
  markSource,
  modeOf,
  skipHistory,
  sourceOf,
} from "@editor-components/core";
import { flushDOM } from "@editor-components/core/binding";

import { type EditorState, Plugin, PluginKey, type SelectionBookmark, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** What `bubbleMenuOf` reads: what the toolbar over the selection shows by, and why it last changed. */
export interface BubbleMenuState {
  /**
   * The selection the toolbar was put away for (`bubbleMenu.close`), until the selection changes:
   * a bookmark, mapped through every edit, another peer's too, so it stays the same text.
   */
  dismissed: SelectionBookmark | null;
  /** The editor has focus. Leaving it counts a moment later, so focus can move into the toolbar first. */
  focused: boolean;
  /** A pointer is down in the text, dragging out a selection, whose release the toolbar waits for. */
  pressed: boolean;
  /**
   * What last changed any of these or the selection: `"pointer"`, `"keyboard"`, `"focus"`,
   * `"focus-out"`, `"escape"`, `"imperative"`.
   */
  source: ChangeSource;
}

const key = new PluginKey<BubbleMenuState>("bubble-menu");
const setState = StateEffect.define<Partial<BubbleMenuState>>({ name: "setState" });

const toolbarFocusRequested = StateEffect.define<null>({ name: "toolbarFocusRequested" });

/** The bubble menu's state, or null in an editor without `bubbleMenu`. */
export const bubbleMenuOf = (state: EditorState): BubbleMenuState | null => key.getState(state) ?? null;

/** Whether words outside code are selected: what the toolbar shows for by default. */
export function textSelected(state: EditorState): boolean {
  const { selection } = state;
  if (selection.empty || !(selection instanceof TextSelection)) return false;
  // Of the text nodes themselves, not the textblocks the selection only touches.
  let prose = false;
  state.doc.nodesBetween(selection.from, selection.to, (node, pos, parent) => {
    if (node.isText && !parent?.type.spec.code && node.text?.slice(Math.max(0, selection.from - pos), selection.to - pos).trim()) prose = true;
    return !prose;
  });
  return prose;
}

/** Options for `bubbleMenuShows`. */
export interface BubbleMenuShowsOptions {
  /** Whether to show for this selection. Default `textSelected`: words outside code are selected. */
  show?: ((state: EditorState) => boolean) | undefined;
  /** The toolbar itself, or a popup it opened, has focus, which keeps it as the editor's own focus does. Default false. */
  toolbarFocused?: boolean | undefined;
}

/**
 * Whether the toolbar over the selection shows in `state`: `show` holds, the editor (or the
 * toolbar) has focus, no pointer is down, it wasn't put away for this selection, and the mode
 * isn't `"view"`.
 */
export function bubbleMenuShows(state: EditorState, { show = textSelected, toolbarFocused = false }: BubbleMenuShowsOptions = {}): boolean {
  const menu = key.getState(state);
  return !!menu && (menu.focused || toolbarFocused) && !menu.pressed && !menu.dismissed && modeOf(state) !== "view" && show(state);
}

const change = (view: EditorView, value: Partial<BubbleMenuState>, source: ChangeSource) => {
  view.dispatch(markSource(skipHistory(StateEffect.add(view.state.tr, setState.of(value))), source));
};

/**
 * Move focus from the text into the toolbar over the selection. Applies while something is
 * selected; the toolbar's hook takes the focus.
 */
const focusBubbleMenu: Command = (state, dispatch) => {
  if (!key.getState(state) || state.selection.empty) return false;
  dispatch?.(skipHistory(StateEffect.add(state.tr, toolbarFocusRequested.of(null))));
  return true;
};

const closeBubbleMenu: Command = (state, dispatch) => {
  if (!key.getState(state) || state.selection.empty) return false;
  dispatch?.(skipHistory(StateEffect.add(state.tr, setState.of({ dismissed: state.selection.getBookmark() }))));
  return true;
};

const openBubbleMenu: Command = (state, dispatch) => {
  if (!key.getState(state)?.dismissed) return false;
  dispatch?.(skipHistory(StateEffect.add(state.tr, setState.of({ dismissed: null }))));
  return true;
};

const focusToolbar = Command.define({ name: "focusToolbar", keys: ["Alt-F10"], prec: Prec.high, fallback: focusBubbleMenu });

/** Put away the toolbar showing over the selection. */
const putAway: Command = (state, dispatch, view) => bubbleMenuShows(state, { show: (s) => !s.selection.empty }) && closeBubbleMenu(state, dispatch, view);

// Lowest, so whatever else takes Escape in the text (a menu, find, a block selection) has it first.
const closeToolbar = Command.define({ name: "closeToolbar", keys: ["Escape"], prec: Prec.lowest, fallback: putAway });

/** The editable's `aria-keyshortcuts` while something is selected: the keys `bubbleMenu.focus` is bound to. */
function shortcuts(state: EditorState): Record<string, string> {
  const keys = state.selection.empty ? [] : Command.keysOf(state, focusToolbar);
  return keys.length ? { "aria-keyshortcuts": ariaKeyShortcuts(keys) } : {};
}

function apply(tr: Transaction, value: BubbleMenuState, state: EditorState): BubbleMenuState {
  const set = StateEffect.valuesOf(tr, setState).at(-1);
  let dismissed = set && "dismissed" in set ? (set.dismissed ?? null) : value.dismissed;
  if (dismissed && !set?.dismissed) {
    dismissed = tr.docChanged ? dismissed.map(changedMapping(tr)) : dismissed;
    if (!dismissed.resolve(tr.doc).eq(tr.selection)) dismissed = null;
  }
  const next = { ...value, ...set, dismissed };
  const same = next.dismissed === value.dismissed && next.focused === value.focused && next.pressed === value.pressed;
  if (same && !tr.selectionSet) return value;
  return { ...next, source: sourceOf(tr, state) };
}

/** Hears focus come to and leave the editor, and a pointer press in it and its release anywhere in its document, which may be a frame's. */
class BubbleMenuView {
  private leaving: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly view: EditorView) {
    view.dom.addEventListener("focus", this.focus);
    view.dom.addEventListener("blur", this.blur);
    view.dom.addEventListener("pointerdown", this.press);
    for (const type of RELEASES) view.dom.ownerDocument.addEventListener(type, this.release);
    // An editor focused before this plugin was added.
    queueMicrotask(() => {
      if (!view.isDestroyed && view.hasFocus() && !this.menu?.focused) change(view, { focused: true }, { reason: "focus" });
    });
  }

  private get menu(): BubbleMenuState | undefined {
    return key.getState(this.view.state);
  }

  private readonly focus = (event: Event) => {
    clearTimeout(this.leaving);
    if (!this.menu?.focused) change(this.view, { focused: true }, { reason: "focus", event });
  };

  // Moving between the text and the toolbar blurs one and focuses the next in the same task.
  private readonly blur = (event: Event) => {
    clearTimeout(this.leaving);
    this.leaving = setTimeout(() => {
      if (!this.view.isDestroyed && !this.view.hasFocus() && this.menu?.focused) change(this.view, { focused: false }, { reason: "focus-out", event });
    });
  };

  private readonly press = (event: PointerEvent) => {
    // Not a right-click's menu or a middle-click's paste, which leave the selection to the toolbar.
    if (!(event.button > 0) && !this.menu?.pressed) change(this.view, { pressed: true }, { reason: "pointer", event });
  };

  // The gesture's own selection (a tap's caret, a double-click's word where the text can't be
  // edited) may not be read yet, and the transaction would draw the old one back over it. On focus
  // the state's is the one to keep, as prosemirror-view puts it back itself.
  private readonly release = (event: Event) => {
    if (!this.menu?.pressed) return;
    flushDOM(this.view);
    change(this.view, { pressed: false }, { reason: "pointer", event });
  };

  destroy() {
    clearTimeout(this.leaving);
    const { dom } = this.view;
    dom.removeEventListener("focus", this.focus);
    dom.removeEventListener("blur", this.blur);
    dom.removeEventListener("pointerdown", this.press);
    for (const type of RELEASES) dom.ownerDocument.removeEventListener(type, this.release);
  }
}

const RELEASES = ["pointerup", "pointercancel", "dragend"] as const;

/**
 * The toolbar over the selected text: whether it shows (`bubbleMenuShows`) and why it last changed,
 * as editor state, so a toolbar in any framework reads the same answer. From the keyboard, Alt+F10
 * (`bubbleMenu.focus`) moves focus into it, as the editable's `aria-keyshortcuts` says while
 * something is selected. `useBubbleMenu` in `/react` reads it, and adds it under `Editor.Root`.
 * The same extension for every call, so adding it twice adds it once.
 */
export function bubbleMenu(): Extension {
  bubbleMenuExtension ??= [
    plugin.of(
      new Plugin<BubbleMenuState>({
        key,
        state: {
          init: () => ({ dismissed: null, focused: false, pressed: false, source: { reason: "imperative" } }),
          apply,
        },
        view: (view) => new BubbleMenuView(view),
      }),
    ),
    contentAttributes.of(shortcuts),
    focusToolbar.keyBinding,
    closeToolbar.keyBinding,
  ];
  return bubbleMenuExtension;
}

let bubbleMenuExtension: Extension | undefined;

/**
 * Put the toolbar away for the selection as it is, until it changes: Escape in the text when nothing
 * else takes it (`bubbleMenu.closeOnEscape`), or for a selection the person didn't make, as find
 * leaves its match selected when it closes. Applies while something is selected.
 */
bubbleMenu.close = closeBubbleMenu;

/** Escape in the text puts the toolbar away, after anything else that takes Escape. Rebind it with `bubbleMenu.closeOnEscape.keys(keys)`. */
bubbleMenu.closeOnEscape = closeToolbar;

/** Bring back a toolbar put away with `bubbleMenu.close`, for the same selection. Applies while it is put away. */
bubbleMenu.open = openBubbleMenu;

/**
 * Move focus from the text into the toolbar over the selection: Alt+F10, as in
 * most editors. Move it with `bubbleMenu.focus.keys(keys)`, or take it off with `bubbleMenu.focus.keys([])`.
 */
bubbleMenu.focus = focusToolbar;

/**
 * The toolbar over the selection was asked to take focus (`bubbleMenu.focus`, Alt+F10): an event, not
 * state. `useBubbleMenu` hears it and focuses the toolbar's first button; a toolbar of your own
 * listens with `useEffectListener(bubbleMenu.focusRequested, …)`.
 */
bubbleMenu.focusRequested = toolbarFocusRequested;

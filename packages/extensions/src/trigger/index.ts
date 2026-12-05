import { definePlugin } from "@editor-components/core";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/*
 * Typed triggers: a character ("/", "@", ":") typed at the start of a block or after a space opens
 * a menu, and the text after it is the menu's query. While a menu is open the arrows, Home, End,
 * Page Up, Page Down, Enter, Tab and Escape go to it; everything else keeps typing. The menu itself is yours: read `openTrigger(state)`
 * and route keys to it with `setMenuKeys`. The React package's `SuggestionMenu` does both. The
 * trigger and its query carry `data-trigger-query` (the menu's kind) while it is open.
 */

interface TriggerState {
  kind: string;
  from: number;
  /** How many characters the trigger is: 1 for `/` and `@`, 2 for `[[`. */
  length: number;
  /** Whether its query may hold a single space (a person's full name). */
  spaced: boolean;
}

/** An open menu: which one, what has been typed after the trigger, and where the trigger is. */
export interface OpenTrigger<Kind extends string = string> {
  kind: Kind;
  query: string;
  from: number;
}

const key = new PluginKey<TriggerState | null>("trigger");
const MENU_KEYS = new Set(["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Enter", "Tab", "Escape"]);

function queryOf(state: EditorState, t: TriggerState): string | null {
  const { from } = state.selection;
  const $t = state.doc.resolve(t.from);
  if (from <= t.from || state.selection.$from.parent !== $t.parent) return null;
  if (from < t.from + t.length) return null;
  const q = state.doc.textBetween(t.from + t.length, from, "\n");
  if (q.length > 32 || /\n|\s\s/.test(q) || (!t.spaced && /\s/.test(q))) return null;
  return q;
}

function opened(chars: Record<string, string>, spaces: Set<string>, docChanged: boolean, old: EditorState, state: EditorState): TriggerState | null {
  if (!docChanged || !state.selection.empty) return null;
  const grew = state.doc.content.size - old.doc.content.size;
  if (grew < 1 || grew > 2) return null;
  const $at = state.selection.$from;
  if ($at.parentOffset < 1 || $at.parent.type.spec.code) return null;
  const text = $at.parent.textBetween(0, $at.parentOffset, "\n", "￼");
  // The longest trigger the text now ends with, so `[[` wins over a `[` of its own.
  const trigger = Object.keys(chars)
    .filter((t) => text.endsWith(t))
    .sort((a, b) => b.length - a.length)[0];
  if (!trigger) return null;
  const kind = chars[trigger]!;
  const before = text.slice(0, -trigger.length);
  if (before.length > 0 && !/[\s(]$/.test(before)) return null;
  return { kind, from: state.selection.from - trigger.length, length: trigger.length, spaced: spaces.has(kind) };
}

function reopenAt(chars: Record<string, string>, spaces: Set<string>, state: EditorState, from: number): TriggerState | null {
  const $from = state.doc.resolve(from);
  const text = $from.parent.textBetween($from.parentOffset, $from.parent.content.size, "\n", "\ufffc");
  const trigger = Object.keys(chars)
    .filter((t) => text.startsWith(t))
    .sort((a, b) => b.length - a.length)[0];
  if (!trigger) return null;
  const kind = chars[trigger]!;
  const t = { kind, from, length: trigger.length, spaced: spaces.has(kind) };
  return queryOf(state, t) === null ? null : t;
}

/** Where an open menu takes its keys, per editor view. */
const menuKeys = new WeakMap<EditorView, (key: string) => void>();

/** Route an open menu's keys (arrows, Home, End, Page Up, Page Down, Enter, Tab) to `handler`; returns a function that stops it. */
export function setMenuKeys(view: EditorView, handler: (key: string) => void): () => void {
  menuKeys.set(view, handler);
  return () => {
    if (menuKeys.get(view) === handler) menuKeys.delete(view);
  };
}

/** Options for `defineTrigger`. */
export interface TriggerOptions {
  /** Which text opens which menu: `{ "/": "slash", "@": "mention", "[[": "page" }`. The longest match wins. */
  chars: Record<string, string>;
  /** Menus whose query may hold one space (a full name). */
  spaced?: readonly string[];
}

/** Menus opened by typing a character. Give it a high priority so it takes Enter before lists do. */
export function defineTrigger({ chars, spaced = [] }: TriggerOptions) {
  const allow = new Set(spaced);
  return definePlugin(
    new Plugin<TriggerState | null>({
      key,
      state: {
        init: () => null,
        apply(tr, value, old, state) {
          const meta = tr.getMeta(key) as TriggerState | { reopen: number } | null | undefined;
          if (meta && "reopen" in meta) return reopenAt(chars, allow, state, meta.reopen);
          if (meta !== undefined) return meta;
          if (!value) return opened(chars, allow, tr.docChanged, old, state);
          const next = { ...value, from: tr.mapping.map(value.from) };
          return queryOf(state, next) === null ? null : next;
        },
      },
      props: {
        // The trigger and its query, as `data-trigger-query="mention"`, for a style that marks what is being typed.
        decorations(state) {
          const open = openTrigger(state);
          if (!open || state.selection.from <= open.from) return null;
          // `data-trigger-empty` while nothing follows the trigger, for a placeholder ("Type to search").
          const attrs: Record<string, string> = { "data-trigger-query": open.kind };
          if (open.query === "") attrs["data-trigger-empty"] = "";
          return DecorationSet.create(state.doc, [Decoration.inline(open.from, state.selection.from, attrs)]);
        },
        handleKeyDown(view, event) {
          if (!key.getState(view.state) || !MENU_KEYS.has(event.key) || event.isComposing) return false;
          if (event.key === "Escape") view.dispatch(view.state.tr.setMeta(key, null));
          else {
            const handler = menuKeys.get(view);
            if (!handler) return false;
            handler(event.key);
          }
          return true;
        },
      },
    }),
  );
}

/** The open menu in this state, if any. */
export function openTrigger<Kind extends string = string>(state: EditorState): OpenTrigger<Kind> | null {
  const t = key.getState(state);
  if (!t) return null;
  const query = queryOf(state, t);
  return query !== null ? { kind: t.kind as Kind, query, from: t.from } : null;
}

/** Close the open menu, in a transaction. */
export const closeTrigger = (tr: Transaction): Transaction => tr.setMeta(key, null);

/**
 * Open the menu of the trigger at `from` (`@Ada Lovelac`, the caret after it), as though it had just
 * been typed: when a mention turns back into its text, say.
 */
export const reopenTrigger = (tr: Transaction, from: number): Transaction => tr.setMeta(key, { reopen: from });

/** Replace the trigger and its query (`/head`) with what was picked, closing the menu. */
export function replaceTrigger(state: EditorState, open: OpenTrigger): Transaction {
  return closeTrigger(state.tr.delete(open.from, state.selection.from));
}

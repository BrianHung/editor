import { closeTrigger, type OpenTrigger, openTrigger, replaceTrigger, setMenuKeys } from "@editor-components/extensions/trigger";
import type { EditorView } from "prosemirror-view";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { chipAnchor } from "../anchor";
import { useEditorContext } from "../context";
import { shallowEqual, useEditorState } from "../hooks";

/** Options for `useSuggestionMenu`. */
export interface UseSuggestionMenuOptions<T> {
  /** Which trigger opens it, as named in `defineTrigger({ chars })`: `"slash"`, `"mention"`. */
  kind: string;
  /** Everything it can offer, filtered by the query; or a function from the query to what to show. */
  items: readonly T[] | ((query: string) => readonly T[]);
  /** The text an item is matched by, for an array of items. Defaults to its `label`, or the item itself. */
  itemToString?: (item: T) => string;
  /**
   * A stable key for an item, when the items are made afresh for each query (search results): the
   * same item must keep its key as the query changes. Use it as the item's React `key` too.
   * Defaults to one per item object.
   */
  itemKey?: (item: T) => string;
  /**
   * Do what was picked. The trigger and its query (`/head`) are already gone and the menu closed:
   * run a command on the view (`setHeading({ level: 2 })(view.state, view.dispatch)`), or insert a mention.
   */
  onSelect: (item: T, view: EditorView) => void;
}

const labelOf = (item: unknown) => (typeof item === "object" && item !== null && "label" in item ? String((item as { label: unknown }).label) : String(item));

/** Matches at the start of a word come first, as in Notion's and Slack's menus. */
function filter<T>(items: readonly T[], query: string, text: (item: T) => string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  const starts: T[] = [];
  const inside: T[] = [];
  for (const item of items) {
    const s = text(item).toLowerCase();
    if (s.startsWith(q) || s.includes(` ${q}`)) starts.push(item);
    else if (s.includes(q)) inside.push(item);
  }
  return [...starts, ...inside];
}

/** React Aria's event for moving a virtual-focus collection's focus to its first item, as its `useAutocomplete` sends while typing. */
const FOCUS_EVENT = "react-aria-focus";

/** The option React Aria has virtually focused: its element id, for `aria-activedescendant`, and its collection key. */
export interface SuggestionMenuActive {
  id: string;
  key: string;
}

/**
 * A menu opened by a trigger (`/`, `@`): what it shows for the query, and picking one. The list is
 * React Aria's listbox with virtual focus, wired to the text as React Aria's `useAutocomplete` wires
 * an input: focus stays in the text, the editor sends the menu's keys to the listbox, and the
 * listbox's virtual focus comes back as the text's `aria-activedescendant`. While it is open the
 * text also gets `aria-expanded`, `aria-haspopup="listbox"`, `aria-autocomplete="list"` and
 * `aria-controls`.
 */
export function useSuggestionMenu<T>({ kind, items, itemToString = labelOf, itemKey, onSelect }: UseSuggestionMenuOptions<T>) {
  const { view } = useEditorContext("SuggestionMenu");
  const open: OpenTrigger | null = useEditorState((state) => {
    const found = openTrigger(state);
    return found && found.kind === kind ? found : null;
  }, shallowEqual);
  const query = open?.query ?? "";
  const isOpen = !!open;
  // Recomputed when the query changes, not on every keystroke elsewhere.
  const results = useMemo(
    () => (isOpen ? (typeof items === "function" ? [...items(query)] : filter(items, query, itemToString)) : []),
    [isOpen, query, items, itemToString],
  );
  const id = useId();
  const listId = `${id}-list`;

  // A stable collection key per item: objects by identity, anything else by its text.
  const keys = useRef(new WeakMap<object, string>());
  const next = useRef(0);
  // Read through a ref, so an inline `itemKey` doesn't make a new `keyOf` each render.
  const keyFn = useRef(itemKey);
  keyFn.current = itemKey;
  const keyOf = useCallback(
    (item: T): string => {
      if (keyFn.current) return `${id}-${keyFn.current(item)}`;
      if (typeof item !== "object" || item === null) return String(item);
      let key = keys.current.get(item);
      if (key === undefined) {
        key = `${id}-${next.current++}`;
        keys.current.set(item, key);
      }
      return key;
    },
    [id],
  );

  const [active, setActive] = useState<SuggestionMenuActive | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const select = (item: T) => {
    const now = view && openTrigger(view.state);
    if (!view || !now) return;
    view.dispatch(replaceTrigger(view.state, now));
    onSelect(item, view);
    view.focus();
  };
  const close = () => {
    if (view) view.dispatch(closeTrigger(view.state.tr));
  };
  /** Picks the item with this collection key: the listbox's `onAction`. */
  const pick = (key: string | number) => {
    const item = results.find((item) => keyOf(item) === String(key));
    if (item !== undefined) select(item);
  };

  // The editor routes the menu's keys here. As `useAutocomplete` does, moving keys go to the
  // listbox, whose React Aria keyboard handling moves its virtual focus; Enter and Tab pick it.
  const latest = useRef({ active, pick, close });
  latest.current = { active, pick, close };
  useEffect(() => {
    if (!isOpen || !view) return;
    return setMenuKeys(view, (key) => {
      const { active, pick, close } = latest.current;
      if (key === "Enter" || key === "Tab") {
        // The option is looked for in the list, which works in a shadow root or another document.
        if (active && listRef.current?.querySelector(`[id="${CSS.escape(active.id)}"]`)) pick(active.key);
        else close();
        return;
      }
      listRef.current?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  }, [view, isOpen]);

  // Typing a query puts the highlight back on the first match, as `useAutocomplete` does for typing forward.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the query changes.
  useEffect(() => {
    listRef.current?.dispatchEvent(new CustomEvent(FOCUS_EVENT, { bubbles: true, cancelable: true, detail: { focusStrategy: "first" } }));
  }, [query]);
  if (!isOpen && active) setActive(null);

  useEffect(() => {
    const dom = view?.dom;
    if (!dom || !isOpen) return;
    dom.setAttribute("aria-expanded", "true");
    dom.setAttribute("aria-haspopup", "listbox");
    dom.setAttribute("aria-autocomplete", "list");
    dom.setAttribute("aria-controls", listId);
    return () => {
      for (const name of ["aria-expanded", "aria-haspopup", "aria-autocomplete", "aria-controls", "aria-activedescendant"]) dom.removeAttribute(name);
    };
  }, [view, isOpen, listId]);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom || !isOpen) return;
    if (active) dom.setAttribute("aria-activedescendant", active.id);
    else dom.removeAttribute("aria-activedescendant");
  }, [view, isOpen, active]);

  const from = open?.from ?? null;
  // The trigger's chip, for a popover to sit under or over: Base UI's `anchor`, Floating UI's
  // reference. A new object for each trigger, as Base UI keeps the first function it is given.
  const anchor = useMemo(() => (view && from !== null ? chipAnchor(view, from, "[data-trigger-query]") : null), [view, from]);
  return { view, open, query, items: results, select, close, anchor, listId, active, keyOf, itemToString, pick, listRef, setActive };
}

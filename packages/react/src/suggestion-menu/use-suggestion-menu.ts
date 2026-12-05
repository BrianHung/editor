import type { Editor } from "@editor-components/core";
import { closeTrigger, type OpenTrigger, openTrigger, replaceTrigger, setMenuKeys } from "@editor-components/extensions/trigger";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useEditorContext } from "../context";

export interface UseSuggestionMenuOptions<T> {
  /** Which trigger opens it, as named in `defineTrigger({ chars })`: `"slash"`, `"mention"`. */
  kind: string;
  /** Everything it can offer, filtered by the query; or a function from the query to what to show. */
  items: readonly T[] | ((query: string) => readonly T[]);
  /** The text an item is matched by, for an array of items. Defaults to its `label`, or the item itself. */
  itemToString?: (item: T) => string;
  /**
   * Do what was picked. The trigger and its query (`/head`) are already gone and the menu closed:
   * run a command (`editor.commands.toggleHeading()`), or insert a mention.
   */
  onSelect: (item: T, editor: Editor) => void;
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

/**
 * A menu opened by a trigger (`/`, `@`): what it shows for the query, which item is highlighted,
 * and picking one. Arrow keys, Enter and Tab come to it from the editor, and focus stays in the
 * text, so typing keeps narrowing it. The editor's element gets `aria-controls` and
 * `aria-activedescendant` while it is open.
 */
export function useSuggestionMenu<T>({ kind, items, itemToString = labelOf, onSelect }: UseSuggestionMenuOptions<T>) {
  const { editor, state } = useEditorContext("SuggestionMenu");
  const found = openTrigger(state);
  const open: OpenTrigger | null = found && found.kind === kind ? found : null;
  const query = open?.query ?? "";
  const isOpen = !!open;
  // Recomputed when the query changes, not on every keystroke elsewhere.
  const results = useMemo(
    () => (isOpen ? (typeof items === "function" ? [...items(query)] : filter(items, query, itemToString)) : []),
    [isOpen, query, items, itemToString],
  );
  const [active, setActive] = useState(0);
  const [shownFor, setShownFor] = useState(query);
  if (shownFor !== query) {
    setShownFor(query);
    setActive(0);
  }
  const highlighted = Math.min(active, Math.max(0, results.length - 1));
  const id = useId();
  const itemId = (index: number) => `${id}-item-${index}`;

  const select = (item: T) => {
    const view = editor.view;
    const now = view && openTrigger(view.state);
    if (!view || !now) return;
    view.dispatch(replaceTrigger(view.state, now));
    onSelect(item, editor);
    view.focus();
  };
  const close = () => {
    const view = editor.view;
    if (view) view.dispatch(closeTrigger(view.state.tr));
  };

  // The editor routes the menu's keys here; the latest results and highlight are read through a ref.
  const latest = useRef({ results, highlighted, select, close });
  latest.current = { results, highlighted, select, close };
  useEffect(() => {
    const view = editor.view;
    if (!isOpen || !view) return;
    return setMenuKeys(view, (key) => {
      const { results, highlighted, select, close } = latest.current;
      if (key === "ArrowDown") setActive(results.length ? (highlighted + 1) % results.length : 0);
      else if (key === "ArrowUp") setActive(results.length ? (highlighted - 1 + results.length) % results.length : 0);
      else if (key === "Enter" || key === "Tab") {
        const item = results[highlighted];
        if (item !== undefined) select(item);
        else close();
      }
    });
  }, [editor, isOpen]);

  useEffect(() => {
    const dom = editor.view?.dom;
    if (!dom || !isOpen) return;
    dom.setAttribute("aria-controls", `${id}-list`);
    dom.setAttribute("aria-expanded", "true");
    if (results.length) dom.setAttribute("aria-activedescendant", itemId(highlighted));
    else dom.removeAttribute("aria-activedescendant");
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-expanded");
      dom.removeAttribute("aria-activedescendant");
    };
  });

  return { editor, open, query, items: results, highlighted, setHighlighted: setActive, select, close, listId: `${id}-list`, itemId };
}

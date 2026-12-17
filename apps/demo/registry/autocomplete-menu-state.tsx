"use client";

import { autocompleteOf, type CompletionSection } from "@editor-components/autocomplete";
import { Autocomplete, type UseAutocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { useEditorState, useEditorView } from "@editor-components/react";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { MenuCompletion } from "@/components/ui/autocomplete-row";

/** Rows a slow source's section shows while it searches, from `AutocompleteMenu.Pending` with a `section`. */
export interface PendingRows {
  section: CompletionSection;
  rows: ReactNode;
}

/** The state an `AutocompleteMenu.Root` gives the parts inside. */
export interface AutocompleteMenuState {
  list: UseAutocomplete<MenuCompletion>;
  /** Whether the menu shows: its trigger's list is open, with something to show. */
  open: boolean;
  /** Nothing to list, and nothing to say so: only a close row, if anything, shows. */
  bare: boolean;
  /** Whether the pointer, rather than the keys, highlights rows: it moved in the list since the last key. */
  pointer: boolean;
  setPointer: (pointer: boolean) => void;
  /** Whether an arrow key has moved the highlight since the list opened: the keys' row is ringed only then. */
  arrowed: boolean;
  pending: PendingRows | null;
  setPending: (pending: PendingRows | null) => void;
  /** The menu's card, which a preview lines up with. */
  card: HTMLElement | null;
  setCard: (card: HTMLElement | null) => void;
}

const MenuContext = createContext<AutocompleteMenuState | null>(null);

/** The nearest `AutocompleteMenu.Root`'s state, for a part of your own: `part` names it in the error outside one. */
export function useAutocompleteMenuState(part: string): AutocompleteMenuState {
  const value = useContext(MenuContext);
  if (!value) throw new Error(`<AutocompleteMenu.${part}> must be inside <AutocompleteMenu.Root>.`);
  return value;
}

/**
 * The menu from the nearest `AutocompleteMenu.Root`, for a popover of your own: `open` is whether it
 * shows (its trigger's list is open and has something to show), and the rest is `useAutocomplete()`'s:
 * `anchor` at the query, `popupProps` for the popup, `close()` for `onOpenChange`.
 */
export function useAutocompleteMenu<C extends MenuCompletion = MenuCompletion>(): UseAutocomplete<C> {
  const { list, open } = useAutocompleteMenuState("Root");
  // The list's completions are the sources' own; the app names their type, as for `useAutocomplete<C>()`.
  return useMemo(() => ({ ...(list as UseAutocomplete<C>), open }), [list, open]);
}

/** Props for `AutocompleteMenu.Root`. */
export interface AutocompleteMenuRootProps {
  /**
   * The characters the list's query starts with (`/`, `@`, or several): this menu shows only those
   * lists, so one editor can have a menu per trigger. Without it, it shows whatever list is open.
   */
  trigger?: string | readonly string[] | undefined;
  /** Stay open when nothing matches, to show `AutocompleteMenu.Empty`. Closed by default. */
  openWhenEmpty?: boolean | undefined;
  /** Stay open while a source answers with nothing listed yet, to show `AutocompleteMenu.Pending`. Closed by default. */
  openWhilePending?: boolean | undefined;
  /** The menu's parts: a `Positioner`, or a popover of your own that reads `useAutocompleteMenu()`. */
  children?: ReactNode | undefined;
}

/**
 * The menu's state, for the parts inside: whether its trigger's list is open and has something to
 * show, which row the keys or the pointer highlight, and the completion list's ARIA (`Autocomplete.Root`).
 * It renders nothing: put `AutocompleteMenu.Positioner` in it, or a popover of your own that reads
 * `useAutocompleteMenu()`.
 */
export function AutocompleteMenuRoot({ trigger, openWhenEmpty = false, openWhilePending = false, children }: AutocompleteMenuRootProps) {
  const list = useAutocomplete<MenuCompletion>();
  const view = useEditorView();
  // The pointer moving in the list highlights rows its way; a key in the text hands them back to the keys.
  const [pointer, setPointer] = useState(false);
  const [arrowed, setArrowed] = useState(false);
  const dom = view?.dom;
  useEffect(() => {
    if (!dom) return;
    const keys = (event: KeyboardEvent) => {
      setPointer(false);
      if (event.key.startsWith("Arrow")) setArrowed(true);
    };
    dom.addEventListener("keydown", keys);
    return () => dom.removeEventListener("keydown", keys);
  }, [dom]);
  // Each list starts afresh, whatever the keys did while none was open.
  const [wasOpen, setWasOpen] = useState(list.open);
  if (wasOpen !== list.open) {
    setWasOpen(list.open);
    setPointer(false);
    setArrowed(false);
  }
  // Which trigger the open list's range starts with.
  const mine = useEditorState((state) => {
    if (!trigger) return true;
    const from = autocompleteOf(state)?.from;
    if (from == null) return false;
    const text = state.doc.textBetween(from, Math.min(from + 4, state.doc.content.size));
    return (typeof trigger === "string" ? [trigger] : trigger).some((t) => text.startsWith(t));
  });
  const [pending, setPending] = useState<PendingRows | null>(null);
  const [card, setCard] = useState<HTMLElement | null>(null);
  // Nothing to list: with a close row, that row is all that shows.
  const bare = !list.options.length && !(list.pending ? openWhilePending : openWhenEmpty);
  const open = list.open && mine && !(bare && !list.closeOption);
  // While the popup fades out, it draws the list it closed on, not the emptied one ("No results").
  const shown = useRef(list);
  if (open) shown.current = list;
  const drawn = open ? list : shown.current;
  const value = useMemo(
    (): AutocompleteMenuState => ({ list: drawn, open, bare, pointer, setPointer, arrowed, pending, setPending, card, setCard }),
    [drawn, open, bare, pointer, arrowed, pending, card],
  );
  return (
    <MenuContext.Provider value={value}>
      <Autocomplete.Root value={drawn}>{children}</Autocomplete.Root>
    </MenuContext.Provider>
  );
}

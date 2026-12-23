import { keepFocus, rectOf, useEditorState, useEditorView, type VirtualAnchor, useCommandEffect } from "@editor-components/react";
import { shallowEqual, useIsomorphicLayoutEffect } from "@editor-components/react/utils";
import type { EditorView } from "prosemirror-view";
import { type MouseEvent, useCallback, useMemo, useEffect, useRef, useState } from "react";
import {
  autocompletion,
  type CompletionState,
  autocompletionOf,
  type Completion,
  type CompletionSection,
  type CompletionOption,
} from "@editor-components/autocomplete";

// The plugin keeps every source's options in one list, so the completion type an app's sources give can't come through its state.
const optionsAs = <C extends Completion>(options: readonly CompletionOption[]): readonly CompletionOption<C>[] => options as readonly CompletionOption<C>[];

/** The open list's options under their sections, in order, each with its index in the list. */
export interface CompletionGroup<C extends Completion = Completion> {
  section: CompletionSection | null;
  options: { option: CompletionOption<C>; index: number }[];
}

/**
 * The query's box: the chip a style draws the trigger and query in (`[data-autocomplete-query]`),
 * so a list under it lines up with its edge, or the caret's box before the chip is drawn.
 */
function queryAnchor(view: EditorView, pos: number): VirtualAnchor {
  return {
    getBoundingClientRect: () => {
      const chip = view.isDestroyed ? null : view.dom.querySelector("[data-autocomplete-query]");
      return chip?.getBoundingClientRect() ?? rectOf(view, { from: pos, to: pos }) ?? new DOMRect();
    },
    contextElement: view.dom,
  };
}

/** What `useAutocomplete` returns. */
export interface UseAutocomplete<C extends Completion = Completion> {
  /** Whether the list shows: options, or a source still answering. */
  open: boolean;
  /** The trigger and query's box: put the list under it, aligned to its start. A new value when another list opens. */
  anchor: VirtualAnchor | null;
  /** Spread on the popover's popup: a press anywhere in it keeps the text's focus. */
  popupProps: { "data-slot": "autocomplete-popup"; onMouseDown: (e: MouseEvent) => void };
  /** Whether a source is still answering; the options are its last answer. */
  pending: boolean;
  /** The options, in order: an option's index here is what `highlight` and `accept` take. */
  options: readonly CompletionOption<C>[];
  /** The options by section, each with its index in `options`, for a list with headings. */
  groups: CompletionGroup<C>[];
  /** Whether the list ends with an option that closes it (its source's `closeOption`), at index `options.length`. */
  closeOption: boolean;
  /** What has been typed after the trigger: `ad` in `@ad`. */
  query: string;
  /** The highlighted option's index, or -1. */
  highlighted: number;
  /** The highlighted option, for a preview beside the list. */
  highlightedOption: CompletionOption<C> | null;
  /** The option whose submenu the list shows, or null for the list itself. */
  parent: CompletionOption<C> | null;
  /** The index of each open submenu's option in the list it opened from, outermost first. */
  path: readonly number[];
  /** Highlight an option. */
  highlight: (index: number) => void;
  /** Pick an option, and put focus back in the text. */
  accept: (index: number) => void;
  /** Close the list, leaving the text as typed. */
  close: () => void;
}

/**
 * The open completion list, for a popover of your own: whether it is open, its options grouped by
 * section, the highlighted one, and an `anchor` at the trigger. The list's keys stay in the text.
 */
export function useAutocomplete<C extends Completion = Completion>(): UseAutocomplete<C> {
  const view = useEditorView();
  const list = useEditorState<CompletionState | null>(autocompletionOf, shallowEqual);
  const query = useEditorState((state) => {
    const at = autocompletionOf(state)?.queryFrom;
    return at == null || at > state.selection.from ? "" : state.doc.textBetween(at, state.selection.from, "\n", "\ufffc");
  });
  const options = optionsAs<C>(list?.options ?? []);
  const groups = useMemo(() => {
    const groups: CompletionGroup<C>[] = [];
    options.forEach((option, index) => {
      const last = groups[groups.length - 1];
      if (last && (last.section?.name ?? null) === (option.section?.name ?? null)) last.options.push({ option, index });
      else groups.push({ section: option.section, options: [{ option, index }] });
    });
    return groups;
  }, [options]);
  const from = list?.from ?? null;
  const anchor = useMemo(() => (view && from !== null ? queryAnchor(view, from) : null), [view, from]);
  const highlight = useCallback((index: number) => void (view && autocompletion.highlight(index)(view.state, view.dispatch, view)), [view]);
  const accept = useCallback(
    (index: number) => {
      if (!view) return;
      autocompletion.acceptAt(index)(view.state, view.dispatch, view);
      view.focus();
    },
    [view],
  );
  const close = useCallback(() => void (view && autocompletion.close(view.state, view.dispatch, view)), [view]);
  const highlighted = list?.highlighted ?? -1;
  return {
    open: !!list,
    anchor,
    popupProps,
    pending: list?.pending ?? false,
    options,
    groups,
    closeOption: list?.closeOption ?? false,
    query,
    highlighted,
    highlightedOption: highlighted >= 0 ? (options[highlighted] ?? null) : null,
    parent: list?.parent ? (optionsAs<C>([list.parent])[0] ?? null) : null,
    path: list?.path ?? noPath,
    highlight,
    accept,
    close,
  };
}

const noPath: readonly number[] = [];
const popupProps = { "data-slot": "autocomplete-popup", onMouseDown: keepFocus() } as const;

/** Options for `useCompletionPreview`. */
export interface UseCompletionPreviewOptions<T> {
  /** Whether the list shows. */
  open: boolean;
  /** The highlighted option's index, `useAutocomplete().highlighted`. */
  highlighted: number;
  /** The highlighted option's preview, if it has one. */
  preview: T | undefined;
}

/** What `useCompletionPreview` returns. */
export interface CompletionPreview<T> {
  /** The preview to show: the highlighted option's, once the highlight has moved since the list opened. */
  preview: T | undefined;
  /** The highlighted row's middle, in pixels from the popup's top, for the preview to center on; null until measured. */
  top: number | null;
}

/**
 * A preview beside a completion list's popup: the highlighted option's, and where its row's middle
 * is, measured again as the highlight moves and the list scrolls. It waits for the first move through
 * the rows, by the keys or the pointer over `popup`: a list just opened shows only its rows.
 */
export function useCompletionPreview<T>(popup: HTMLElement | null, { open, highlighted, preview }: UseCompletionPreviewOptions<T>): CompletionPreview<T> {
  const [moved, setMoved] = useState(false);
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!open) {
      openedAt.current = null;
      setMoved(false);
    } else if (openedAt.current === null) openedAt.current = highlighted;
    else if (highlighted !== openedAt.current) setMoved(true);
  }, [open, highlighted]);
  useEffect(() => {
    if (!open || !popup) return;
    const move = () => setMoved(true);
    popup.addEventListener("pointermove", move, { once: true });
    return () => popup.removeEventListener("pointermove", move);
  }, [open, popup]);
  const shown = open && moved ? preview : undefined;
  const [top, setTop] = useState<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the highlight moves.
  useIsomorphicLayoutEffect(() => {
    if (!shown) return;
    let frame = 0;
    const place = () => {
      const row = popup?.querySelector<HTMLElement>("[data-slot=autocomplete-item][data-highlighted]");
      const box = popup?.getBoundingClientRect();
      // The popup mounts a frame after the list opens: look again then.
      if (!row || !box) {
        frame = requestAnimationFrame(place);
        return;
      }
      const r = row.getBoundingClientRect();
      setTop(r.top + r.height / 2 - box.top);
    };
    place();
    const list = popup?.querySelector("[data-slot=autocomplete-list]");
    list?.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      list?.removeEventListener("scroll", place);
    };
  }, [shown, highlighted, popup]);
  return { preview: shown, top };
}

/** Options for `useCompletionList`. */
export interface UseCompletionListOptions {
  /** The listbox's id, which the text's `aria-controls` names. */
  id: string;
  /** The listbox's `aria-label`, which announcements say: "Blocks, 12 results". */
  label?: string | undefined;
  /** The list moves its own highlight and picks with its own keys (`autocompletion.setList`'s `ownKeys`). */
  ownKeys?: boolean | undefined;
  /** How many options a row holds in a grid (`autocompletion.setList`'s `columns`); 1, a list, by default. */
  columns?: number | undefined;
}

/**
 * While the component is mounted, the listbox `id` is the list on screen: the React way to call
 * `autocompletion.setList`, for a list of your own. `Autocomplete.List` calls it.
 */
export function useCompletionList({ id, label, ownKeys = false, columns = 1 }: UseCompletionListOptions): void {
  const view = useEditorView();
  useCommandEffect(() => autocompletion.setList(id, { ownKeys, label, columns }), [id, ownKeys, label, columns]);
  // The list goes when it unmounts or its id changes. A pick unmounts it inside the pick's own
  // dispatch, which React is still committing, so the editor's dispatch waits for a microtask, as
  // useCommandEffect's does; queued from a layout cleanup, it runs before the next list's.
  useIsomorphicLayoutEffect(() => {
    if (!view) return;
    return () =>
      queueMicrotask(() => {
        if (!view.isDestroyed) autocompletion.setList(null, { ifCurrent: id })(view.state, view.dispatch);
      });
  }, [view, id]);
}

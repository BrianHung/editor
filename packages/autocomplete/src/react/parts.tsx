import { rectOf, shallowEqual, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type ComponentPropsWithoutRef,
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import {
  acceptCompletion,
  type AutocompleteState,
  autocompleteState,
  type Completion,
  type CompletionSection,
  closeCompletion,
  highlightCompletion,
  type Option,
  setCompletionList,
} from "@editor-components/autocomplete";

/** The open list's options under their sections, in order, each with its index in the list. */
export interface CompletionGroup<C extends Completion = Completion> {
  section: CompletionSection | null;
  options: { option: Option<C>; index: number }[];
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

/** Keeps the text's focus and selection while the pointer presses in the list. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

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
  options: readonly Option<C>[];
  groups: CompletionGroup<C>[];
  /** Whether the list ends with an option that closes it (its source's `closeOption`), at index `options.length`. */
  closeOption: boolean;
  /** What has been typed after the trigger: `ad` in `@ad`. */
  query: string;
  /** The highlighted option's index, or -1. */
  highlighted: number;
  /** The highlighted option, for a preview beside the list. */
  highlightedOption: Option<C> | null;
  /** Highlight an option. */
  highlight: (index: number) => void;
  /** Pick an option, and put focus back in the text. */
  accept: (index: number) => void;
  close: () => void;
}

/**
 * The open completion list, for a popover of your own: whether it is open, its options grouped by
 * section, the highlighted one, and an `anchor` at the trigger. The list's keys stay in the text.
 */
export function useAutocomplete<C extends Completion = Completion>(): UseAutocomplete<C> {
  const view = useEditorView();
  const list = useEditorState(autocompleteState, shallowEqual) as AutocompleteState | null;
  const query = useEditorState((state) => {
    const at = autocompleteState(state)?.queryFrom;
    return at == null || at > state.selection.from ? "" : state.doc.textBetween(at, state.selection.from, "\n", "\ufffc");
  });
  const options = (list?.options ?? []) as readonly Option<C>[];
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
  const highlight = useCallback((index: number) => void (view && highlightCompletion(index)(view.state, view.dispatch, view)), [view]);
  const accept = useCallback(
    (index: number) => {
      if (!view) return;
      acceptCompletion(index)(view.state, view.dispatch, view);
      view.focus();
    },
    [view],
  );
  const close = useCallback(() => void (view && closeCompletion()(view.state, view.dispatch, view)), [view]);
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
    highlight,
    accept,
    close,
  };
}

const popupProps = { "data-slot": "autocomplete-popup", onMouseDown: keepFocus } as const;

interface Value {
  list: UseAutocomplete;
  /** The listbox's id; `${id}-${index}` names each option. */
  id: string;
}
const Context = createContext<Value | null>(null);

function useList(part: string): Value {
  const value = useContext(Context);
  if (!value) throw new Error(`<Autocomplete.${part}> must be inside <Autocomplete.Root>.`);
  return value;
}

/**
 * While the component is mounted, the listbox `id` is the list on screen: the React way to call
 * `setCompletionList`, for a list of your own. `Autocomplete.Root` calls it.
 */
export function useCompletionList(id: string, { ownKeys = false }: { ownKeys?: boolean } = {}): void {
  const view = useEditorView();
  useLayoutEffect(() => {
    if (!view) return;
    // After React's commit: a dispatch now would flush a render inside this one. Still before a key can come.
    const later = (command: Command) =>
      queueMicrotask(() => {
        if (!view.isDestroyed) command(view.state, view.dispatch);
      });
    later(setCompletionList(id, { ownKeys }));
    return () => later(setCompletionList(null, { ifCurrent: id }));
  }, [view, id, ownKeys]);
}

/**
 * Gives the parts the list from `useAutocomplete`, and names it to the text: while it is mounted,
 * the text's `aria-controls` and `aria-activedescendant` point into it.
 */
export function Root<C extends Completion>({ value, children }: { value: UseAutocomplete<C>; children?: ReactNode }) {
  const id = useId();
  useCompletionList(id);
  const context = useMemo(() => ({ list: value as unknown as UseAutocomplete, id }), [value, id]);
  return <Context.Provider value={context}>{children}</Context.Provider>;
}

/** Props for `List`. */
export interface ListProps extends Omit<ComponentPropsWithoutRef<"div">, "id" | "role"> {
  /** What a screen reader calls it: "Blocks", "People". */
  "aria-label": string;
}

/**
 * The listbox, named by the text's `aria-controls`; the text's `aria-activedescendant` points at the
 * highlighted option, so focus stays in the text. `aria-busy` and `data-pending` while a source is
 * answering. A press in it keeps the text's focus and selection.
 */
export function List({ onMouseDown, children, ...props }: ListProps) {
  const { list, id } = useList("List");
  return (
    <div
      data-slot="autocomplete-list"
      {...props}
      id={id}
      role="listbox"
      aria-owns={list.closeOption ? `${id}-${list.options.length}` : undefined}
      aria-busy={list.pending || undefined}
      data-pending={list.pending || undefined}
      onMouseDown={(e) => {
        keepFocus(e);
        onMouseDown?.(e);
      }}
    >
      {children}
    </div>
  );
}

/** Props for `Group`. */
export interface GroupProps extends ComponentPropsWithoutRef<"div"> {
  /** The section's heading, shown and naming the group. */
  label?: ReactNode;
  labelProps?: ComponentPropsWithoutRef<"div">;
}

/** A section's options under its heading: `role="group"`, named by it. */
export function Group({ label, labelProps, children, ...props }: GroupProps) {
  const labelId = useId();
  return (
    <div data-slot="autocomplete-group" role="group" aria-labelledby={label ? labelId : undefined} {...props}>
      {label && (
        <div data-slot="autocomplete-group-label" role="presentation" {...labelProps} id={labelId}>
          {label}
        </div>
      )}
      {children}
    </div>
  );
}

/** Props for `Item`. */
export interface ItemProps extends Omit<ComponentPropsWithoutRef<"div">, "id" | "role"> {
  /** Its index in the list, from `groups`. */
  index: number;
}

/**
 * One option: `data-highlighted` and `aria-selected` while highlighted, scrolled into view then.
 * Moving the pointer onto it highlights it, and a click picks it.
 */
export function Item({ index, onMouseMove, onClick, ...props }: ItemProps) {
  const { list, id } = useList("Item");
  const ref = useRef<HTMLDivElement>(null);
  const highlighted = list.highlighted === index;
  useLayoutEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);
  return (
    <div
      data-slot="autocomplete-item"
      {...props}
      ref={ref}
      id={`${id}-${index}`}
      role="option"
      aria-selected={highlighted}
      data-highlighted={highlighted || undefined}
      onMouseMove={(e) => {
        // A real move, not the list scrolling under a still pointer.
        if (!highlighted && (e.movementX || e.movementY)) list.highlight(index);
        onMouseMove?.(e);
      }}
      onClick={(e) => {
        list.accept(index);
        onClick?.(e);
      }}
    />
  );
}

/**
 * The option that closes the list, after the others (a source's `closeOption`): highlighted and
 * picked as an `Item` is, and Enter on it closes the list as Escape does. Renders only while the
 * list has one. It goes after the `List`, outside its scroll, and the `List` owns it (`aria-owns`).
 */
export function CloseItem({ onMouseDown, ...props }: Omit<ItemProps, "index">) {
  const { list } = useList("CloseItem");
  if (!list.closeOption) return null;
  return (
    <Item
      data-slot="autocomplete-close"
      {...props}
      index={list.options.length}
      onMouseDown={(e) => {
        // Outside the list, a press keeps the text's focus all the same.
        keepFocus(e);
        onMouseDown?.(e);
      }}
    />
  );
}

/** An option's label, with the part the query matched in `<mark>`s. */
export function Label({ option, ...props }: { option: Option } & ComponentPropsWithoutRef<"span">) {
  const { completion, match } = option;
  if (completion.displayLabel !== undefined || !match.length) return <span {...props}>{completion.displayLabel ?? completion.label}</span>;
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [from, to] of match) {
    if (from > at) parts.push(completion.label.slice(at, from));
    parts.push(
      <mark key={from} data-slot="autocomplete-match">
        {completion.label.slice(from, to)}
      </mark>,
    );
    at = to;
  }
  parts.push(completion.label.slice(at));
  return <span {...props}>{parts}</span>;
}

/**
 * Shown while a source is answering with nothing to show yet (`pending`), or when nothing matches
 * (`empty`): a live region. Render it beside the `List`, not in it: a listbox holds only options and groups.
 */
export function Status({ pending, empty, ...props }: { pending?: ReactNode; empty?: ReactNode } & ComponentPropsWithoutRef<"div">) {
  const { list } = useList("Status");
  const content = list.options.length ? null : list.pending ? pending : empty;
  return (
    <div data-slot="autocomplete-status" role="status" data-pending={list.pending || undefined} {...props}>
      {content}
    </div>
  );
}

import { lineAnchor, shallowEqual, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentPropsWithoutRef, createContext, type ReactNode, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef } from "react";
import {
  acceptCompletion,
  closeCompletion,
  type Completion,
  type CompletionSection,
  completionId,
  type Open,
  type Option,
  openCompletion,
  setSelectedCompletion,
} from "../index";

/** The open list's options under their sections, in order, each with its index in the list. */
export interface Group<C extends Completion = Completion> {
  section: CompletionSection | null;
  options: { option: Option<C>; index: number }[];
}

/** The query's box (the chip the trigger and query are drawn in), or the trigger's line; a list under it lines up with its left edge. */
function queryAnchor(view: EditorView, from: number): VirtualAnchor {
  const line = lineAnchor(view, from);
  return {
    getBoundingClientRect: () => {
      const box = line.getBoundingClientRect();
      const chip = view.isDestroyed ? null : view.dom.querySelector("[data-autocomplete-query]");
      if (!chip) return box;
      const rect = chip.getBoundingClientRect();
      return new DOMRect(rect.left, box.top, rect.width, box.height);
    },
    contextElement: view.dom,
  };
}

/**
 * The open completion list, for a popover of your own: whether it is open, its options grouped by
 * section, the highlighted one, and an `anchor` at the trigger. The list's keys stay in the text.
 */
export function useAutocomplete<C extends Completion = Completion>() {
  const view = useEditorView();
  const open = useEditorState((state) => openCompletion(state), shallowEqual) as Open | null;
  const id = useEditorState((state) => completionId(state)) ?? "";
  const options = (open?.options ?? []) as readonly Option<C>[];
  const groups = useMemo(() => {
    const groups: Group<C>[] = [];
    options.forEach((option, index) => {
      const last = groups[groups.length - 1];
      if (last && (last.section?.name ?? null) === (option.section?.name ?? null)) last.options.push({ option, index });
      else groups.push({ section: option.section, options: [{ option, index }] });
    });
    return groups;
  }, [options]);
  const from = open?.from ?? null;
  const anchor = useMemo(() => (view && from !== null ? queryAnchor(view, from) : null), [view, from]);
  const select = useCallback((index: number) => view && setSelectedCompletion(index)(view.state, view.dispatch, view), [view]);
  const accept = useCallback(
    (index: number) => {
      if (!view) return;
      acceptCompletion(view.state, view.dispatch, view, index);
      view.focus();
    },
    [view],
  );
  const close = useCallback(() => view && closeCompletion(view.state, view.dispatch, view), [view]);
  return {
    /** Whether the list shows: options, or a source still answering. */
    open: !!open,
    /** Whether a source is still answering; the options are its last answer. */
    pending: open?.pending ?? false,
    options,
    groups,
    /** The highlighted option's index, or -1. */
    selected: open?.selected ?? -1,
    /** The highlighted option, for a preview beside the list. */
    active: open && open.selected >= 0 ? (options[open.selected] ?? null) : null,
    /** The trigger and query's box: put the list under it, aligned to its start. */
    anchor,
    /** The list's id; the text's `aria-controls` names it. */
    id,
    optionId: (index: number) => `${id}-${index}`,
    select,
    accept,
    close,
  };
}

type Value = ReturnType<typeof useAutocomplete>;
const Context = createContext<Value | null>(null);

function useList(part: string): Value {
  const value = useContext(Context);
  if (!value) throw new Error(`<Autocomplete.${part}> must be inside <Autocomplete.Provider>.`);
  return value;
}

/** Gives the parts the list from `useAutocomplete`. */
// biome-ignore lint/suspicious/noExplicitAny: any completion type.
export function Provider({ value, children }: { value: ReturnType<typeof useAutocomplete<any>>; children?: ReactNode }) {
  return <Context.Provider value={value as Value}>{children}</Context.Provider>;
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
  const list = useList("List");
  return (
    <div
      data-slot="autocomplete-list"
      {...props}
      id={list.id}
      role="listbox"
      aria-busy={list.pending || undefined}
      data-pending={list.pending || undefined}
      onMouseDown={(e) => {
        e.preventDefault();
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
  const list = useList("Item");
  const ref = useRef<HTMLDivElement>(null);
  const highlighted = list.selected === index;
  useLayoutEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);
  return (
    <div
      data-slot="autocomplete-item"
      {...props}
      ref={ref}
      id={list.optionId(index)}
      role="option"
      aria-selected={highlighted}
      data-highlighted={highlighted || undefined}
      onMouseMove={(e) => {
        // A real move, not the list scrolling under a still pointer.
        if (!highlighted && (e.movementX || e.movementY)) list.select(index);
        onMouseMove?.(e);
      }}
      onClick={(e) => {
        list.accept(index);
        onClick?.(e);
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

/** Shown while a source is answering with nothing to show yet (`pending`), or when nothing matches (`empty`): a live region. */
export function Status({ pending, empty, ...props }: { pending?: ReactNode; empty?: ReactNode } & ComponentPropsWithoutRef<"div">) {
  const list = useList("Status");
  const content = list.options.length ? null : list.pending ? pending : empty;
  return (
    <div data-slot="autocomplete-status" role="status" data-pending={list.pending || undefined} {...props}>
      {content}
    </div>
  );
}

import { createContext, forwardRef, memo, type ReactNode, useContext, useId, useMemo, useRef, useState } from "react";
import { keepFocus, type PartDataAttributes, type PartProps, type PartState } from "@editor-components/react";
import { defaultAction, slotAttribute, usePart } from "@editor-components/react/utils";
import type { Completion, CompletionOption } from "@editor-components/autocomplete";
import { completionOptionId } from "#internal";
import type { UseAutocomplete } from "./use-autocomplete";
import { useCompletionList } from "./use-autocomplete";
import { editorError } from "@editor-components/core";
import { type ValueStore, useIsomorphicLayoutEffect, useStoreSlice, useValueStore } from "@editor-components/react-internal";

interface Value {
  /** The list, for each part to select its slice of, so it draws again only when that changes. */
  list: ValueStore<UseAutocomplete>;
  /** The listbox's id; `${id}-${index}` names each option. */
  id: string;
}
const Context = createContext<Value | null>(null);

/** Whether the parts are in a grid (`List`'s `columns`): rows of cells rather than a list of options. */
const InGrid = createContext(false);

function useList(part: string): Value {
  const value = useContext(Context);
  if (!value) throw editorError("autocomplete/outside-root", `<Autocomplete.${part}> must be inside <Autocomplete.Root>.`);
  return value;
}

/** The part's slice of the list, compared shallowly. */
function useSlice<S>(part: string, select: (list: UseAutocomplete, id: string) => S): S {
  const { list, id } = useList(part);
  return useStoreSlice(list, (value) => select(value, id));
}

/** Props for `Autocomplete.Root`. */
export interface RootProps<C extends Completion = Completion> {
  /** What `useAutocomplete()` returns, for the parts inside. */
  value: UseAutocomplete<C>;
  /** The parts. */
  children?: ReactNode | undefined;
}

/** Gives the parts the list from `useAutocomplete`. */
export function Root<C extends Completion>({ value, children }: RootProps<C>) {
  const id = useId();
  const list = useValueStore<UseAutocomplete>(value);
  const context = useMemo((): Value => ({ list, id }), [list, id]);
  return <Context.Provider value={context}>{children}</Context.Provider>;
}

/** A list's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface ListState extends PartState {
  /** It shows an option's submenu. */
  submenu: boolean;
  /** A source is answering. */
  pending: boolean;
}

/** Props for `List`. */
export interface ListProps extends Omit<PartProps<"div", ListState>, "id" | "role"> {
  /** What a screen reader calls it: "Blocks", "People". A submenu is named by its option's label. */
  "aria-label": string;
  /** How many options a row holds, for a grid: ↑ ↓ move a row and ← → an option. 1, a list, by default. */
  columns?: number | undefined;
}

/**
 * The listbox, or with `columns` a grid of options in `Row`s, each a cell: while it is mounted, the
 * text's `aria-controls` names it and its `aria-activedescendant` points at the highlighted option,
 * so focus stays in the text, and its name is what announcements say ("Blocks, 12 results").
 * `aria-busy` and `data-pending` while a source is answering. A press in it keeps the text's focus
 * and selection.
 */
export const List = forwardRef<HTMLDivElement, ListProps>(function List({ onMouseDown, children, render, columns, ...props }, ref) {
  const list = useSlice("List", (list, id) => ({
    id,
    parent: list.parent?.completion.label,
    pending: list.pending,
    closeOption: list.closeOption,
    closeId: completionOptionId(id, list.path, list.options.length),
  }));
  const { id } = list;
  const label = list.parent ?? props["aria-label"];
  useCompletionList({ id, label, columns });
  const grid = (columns ?? 1) > 1;
  const element = usePart({
    render,
    ref,
    state: { submenu: !!list.parent, pending: list.pending } satisfies ListState,
    props: {
      "data-slot": "autocomplete-list",
      ...props,
      "aria-label": label,
      id,
      role: grid ? "grid" : "listbox",
      "aria-owns": list.closeOption ? list.closeId : undefined,
      "aria-busy": list.pending || undefined,
      onMouseDown: keepFocus(onMouseDown),
      children,
    },
  });
  return <InGrid.Provider value={grid}>{element}</InGrid.Provider>;
});

export const ListDataAttributes = {
  ...slotAttribute,
  /** Present while it shows an option's submenu. */
  submenu: "data-submenu",
  /** Present while a source is answering. */
  pending: "data-pending",
} as const satisfies PartDataAttributes<ListState>;

/** Props for `Row`. */
export type RowProps = PartProps<"div">;

/** One row of a grid's cells (`List`'s `columns`), the `Item`s ↑ and ↓ move between. */
export const Row = forwardRef<HTMLDivElement, RowProps>(function Row({ render, ...props }, ref) {
  return usePart({ render, ref, props: { "data-slot": "autocomplete-row", role: "row", ...props } });
});

export const RowDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Props for `Group`. */
export type GroupProps = PartProps<"div">;

/** The group a `GroupLabel` names: the setter of its `aria-labelledby`. */
const GroupContext = createContext<((id: string | undefined) => void) | null>(null);

/** A section's options, under a `GroupLabel`: `role="group"`, or in a grid its rows' `rowgroup`, named by it. */
export const Group = forwardRef<HTMLDivElement, GroupProps>(function Group({ render, ...props }, ref) {
  const [labelId, setLabelId] = useState<string | undefined>();
  const grid = useContext(InGrid);
  const element = usePart({
    render,
    ref,
    props: { "data-slot": "autocomplete-group", role: grid ? "rowgroup" : "group", "aria-labelledby": labelId, ...props },
  });
  return <GroupContext.Provider value={setLabelId}>{element}</GroupContext.Provider>;
});

export const GroupDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Props for `GroupLabel`. */
export type GroupLabelProps = PartProps<"div">;

/** A section's heading, which names its `Group`. */
export const GroupLabel = memo(
  forwardRef<HTMLDivElement, GroupLabelProps>(function GroupLabel({ render, id: given, ...props }, ref) {
    const own = useId();
    const id = given ?? own;
    const name = useContext(GroupContext);
    useIsomorphicLayoutEffect(() => {
      name?.(id);
      return () => name?.(undefined);
    }, [name, id]);
    return usePart({ render, ref, props: { "data-slot": "autocomplete-group-label", role: "presentation", id, ...props } });
  }),
);

export const GroupLabelDataAttributes = slotAttribute satisfies PartDataAttributes;

/** An option's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface ItemState extends PartState {
  /** It is the highlighted option, which Enter picks. */
  highlighted: boolean;
}

/** Props for `Item`. */
export interface ItemProps extends Omit<PartProps<"div", ItemState>, "id" | "role"> {
  /** Its index in the list, from `groups`. */
  index: number;
}

/**
 * One option, or in a grid one cell (`gridcell`): `data-highlighted` and `aria-selected` while
 * highlighted, scrolled into view then.
 * Moving the pointer onto it highlights it, and a click picks it. One with a `submenu` has
 * `aria-haspopup`, and a click shows its submenu in the list's place; the text's
 * `aria-activedescendant` follows into it. Mark hints in it (a shortcut, "Enter") `aria-hidden`,
 * so its name is its label.
 */
export const Item = memo(
  forwardRef<HTMLDivElement, ItemProps>(function Item({ index, onMouseMove, onClick, render, ...props }, forwarded) {
    const list = useSlice("Item", (list, id) => ({
      id: completionOptionId(id, list.path, index),
      highlighted: list.highlighted === index,
      // The pointer's first move onto the highlighted option still takes it from the keys.
      pointer: list.highlightReason === "pointer",
      submenu: !!list.options[index]?.completion.submenu?.length,
      highlight: list.highlight,
      accept: list.accept,
    }));
    const ref = useRef<HTMLDivElement | null>(null);
    const { highlighted, submenu } = list;
    const grid = useContext(InGrid);
    useIsomorphicLayoutEffect(() => {
      if (highlighted) ref.current?.scrollIntoView({ block: "nearest" });
    }, [highlighted]);
    return usePart({
      render,
      ref: [ref, forwarded],
      state: { highlighted } satisfies ItemState,
      props: {
        "data-slot": "autocomplete-item",
        ...props,
        id: list.id,
        role: grid ? "gridcell" : "option",
        "aria-selected": highlighted,
        "aria-haspopup": submenu ? "listbox" : undefined,
        onMouseMove: defaultAction(onMouseMove, (e) => {
          // A real move, not the list scrolling under a still pointer.
          if ((!highlighted || !list.pointer) && (e.movementX || e.movementY)) list.highlight(index, { reason: "pointer", event: e.nativeEvent });
        }),
        onClick: defaultAction(onClick, (e) => list.accept(index, { reason: "pointer", event: e.nativeEvent })),
      },
    });
  }),
);

export const ItemDataAttributes = {
  ...slotAttribute,
  /** Present while it is the highlighted option. */
  highlighted: "data-highlighted",
} as const satisfies PartDataAttributes<ItemState>;

/**
 * The option that closes the list, after the others (a source's `closeOption`): highlighted and
 * picked as an `Item` is, and Enter on it closes the list as Escape does. Renders only while the
 * list has one. It goes after the `List`, outside its scroll, and the `List` owns it (`aria-owns`).
 */
export const CloseItem = forwardRef<HTMLDivElement, Omit<ItemProps, "index">>(function CloseItem({ onMouseDown, ...props }, ref) {
  const list = useSlice("CloseItem", (list) => ({ closeOption: list.closeOption, at: list.options.length }));
  if (!list.closeOption) return null;
  return (
    <Item
      data-slot="autocomplete-close"
      {...props}
      ref={ref}
      index={list.at}
      // Outside the list, a press keeps the text's focus all the same.
      onMouseDown={keepFocus(onMouseDown)}
    />
  );
});

export const CloseItemDataAttributes = ItemDataAttributes;

/** Props for `Label`. */
export interface LabelProps extends PartProps<"span"> {
  /** The option whose label it shows, as `Autocomplete.List` gives it. */
  option: CompletionOption;
}

/** An option's label, with the part the query matched in `<mark>`s. */
export const Label = forwardRef<HTMLSpanElement, LabelProps>(function Label({ option, render, ...props }, ref) {
  const { completion, match } = option;
  const plain = completion.displayLabel !== undefined || !match.length;
  return usePart({
    render,
    ref,
    defaultTagName: "span",
    props: {
      "data-slot": "autocomplete-label",
      ...props,
      children: plain ? (completion.displayLabel ?? completion.label) : highlighted(completion.label, match),
    },
  });
});

export const LabelDataAttributes = slotAttribute satisfies PartDataAttributes;

/** `label` with the ranges of `match` marked. */
function highlighted(label: string, match: CompletionOption["match"]): ReactNode[] {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [from, to] of match) {
    if (from > at) parts.push(label.slice(at, from));
    parts.push(
      <mark key={from} data-slot="autocomplete-match">
        {label.slice(from, to)}
      </mark>,
    );
    at = to;
  }
  parts.push(label.slice(at));
  return parts;
}

/** The status's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface StatusState extends PartState {
  /** A source is answering. */
  pending: boolean;
}

/** Props for `Status`. */
export interface StatusProps extends PartProps<"div", StatusState> {
  /** Shown while a source is answering and nothing is listed yet. */
  pending?: ReactNode | undefined;
  /** Shown when nothing matches. */
  empty?: ReactNode | undefined;
}

/**
 * Shown while a source is answering with nothing to show yet (`pending`), or when nothing matches
 * (`empty`). It is for the eye: the editor's own live region, on the page before the list opens,
 * says the count ("No results"). Render it beside the `List`, not in it: a listbox holds only
 * options and groups.
 */
export const Status = memo(
  forwardRef<HTMLDivElement, StatusProps>(function Status({ pending, empty, render, ...props }, ref) {
    const list = useSlice("Status", (list) => ({ some: list.options.length > 0, pending: list.pending }));
    const content = list.some ? null : list.pending ? pending : empty;
    return usePart({
      render,
      ref,
      state: { pending: list.pending } satisfies StatusState,
      props: { "data-slot": "autocomplete-status", ...props, children: content },
    });
  }),
);

export const StatusDataAttributes = {
  ...slotAttribute,
  /** Present while a source is answering. */
  pending: "data-pending",
} as const satisfies PartDataAttributes<StatusState>;

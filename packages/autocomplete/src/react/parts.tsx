import { createContext, forwardRef, type ReactNode, useContext, useId, useMemo, useRef, useState } from "react";
import { keepFocus, Part, type PartProps, useIsomorphicLayoutEffect, useMergedRef } from "@editor-components/react";
import type { Completion, CompletionOption } from "@editor-components/autocomplete";
import { completionOptionId } from "#internal";
import type { UseAutocomplete } from "./use-autocomplete";
import { useCompletionList } from "./use-completion-list";
import { editorError } from "@editor-components/core/internal";

interface Value {
  list: UseAutocomplete;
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
  const context = useMemo((): Value => ({ list: value, id }), [value, id]);
  return <Context.Provider value={context}>{children}</Context.Provider>;
}

/** Props for `List`. */
export interface ListProps extends Omit<PartProps<"div">, "id" | "role"> {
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
  const { list, id } = useList("List");
  const label = list.parent ? list.parent.completion.label : props["aria-label"];
  useCompletionList({ id, label, columns });
  const grid = (columns ?? 1) > 1;
  return (
    <InGrid.Provider value={grid}>
      <Part render={render}>
        {/* biome-ignore lint/a11y: a listbox or, with columns, a grid; Biome reads no role from a conditional. */}
        <div
          data-slot="autocomplete-list"
          {...props}
          ref={ref}
          aria-label={label}
          data-submenu={list.parent ? "" : undefined}
          id={id}
          role={grid ? "grid" : "listbox"}
          aria-owns={list.closeOption ? completionOptionId(id, list, list.options.length) : undefined}
          aria-busy={list.pending || undefined}
          data-pending={list.pending || undefined}
          onMouseDown={keepFocus(onMouseDown)}
        >
          {children}
        </div>
      </Part>
    </InGrid.Provider>
  );
});

/** Props for `Row`. */
export type RowProps = PartProps<"div">;

/** One row of a grid's cells (`List`'s `columns`), the `Item`s ↑ and ↓ move between. */
export const Row = forwardRef<HTMLDivElement, RowProps>(function Row({ render, ...props }, ref) {
  return (
    <Part render={render}>
      <div data-slot="autocomplete-row" role="row" {...props} ref={ref} />
    </Part>
  );
});

/** Props for `Group`. */
export type GroupProps = PartProps<"div">;

/** The group a `GroupLabel` names: the setter of its `aria-labelledby`. */
const GroupContext = createContext<((id: string | undefined) => void) | null>(null);

/** A section's options, under a `GroupLabel`: `role="group"`, or in a grid its rows' `rowgroup`, named by it. */
export const Group = forwardRef<HTMLDivElement, GroupProps>(function Group({ render, ...props }, ref) {
  const [labelId, setLabelId] = useState<string | undefined>();
  const grid = useContext(InGrid);
  return (
    <GroupContext.Provider value={setLabelId}>
      <Part render={render}>
        {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: a group or, in a grid, a rowgroup; Biome reads no role from a conditional. */}
        <div data-slot="autocomplete-group" role={grid ? "rowgroup" : "group"} aria-labelledby={labelId} {...props} ref={ref} />
      </Part>
    </GroupContext.Provider>
  );
});

/** Props for `GroupLabel`. */
export type GroupLabelProps = PartProps<"div">;

/** A section's heading, which names its `Group`. */
export const GroupLabel = forwardRef<HTMLDivElement, GroupLabelProps>(function GroupLabel({ render, id: given, ...props }, ref) {
  const own = useId();
  const id = given ?? own;
  const name = useContext(GroupContext);
  useIsomorphicLayoutEffect(() => {
    name?.(id);
    return () => name?.(undefined);
  }, [name, id]);
  return (
    <Part render={render}>
      <div data-slot="autocomplete-group-label" role="presentation" id={id} {...props} ref={ref} />
    </Part>
  );
});

/** Props for `Item`. */
export interface ItemProps extends Omit<PartProps<"div">, "id" | "role"> {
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
export const Item = forwardRef<HTMLDivElement, ItemProps>(function Item({ index, onMouseMove, onClick, render, ...props }, forwarded) {
  const { list, id } = useList("Item");
  const ref = useRef<HTMLDivElement | null>(null);
  const refs = useMergedRef(ref, forwarded);
  const highlighted = list.highlighted === index;
  const submenu = !!list.options[index]?.completion.submenu?.length;
  const grid = useContext(InGrid);
  useIsomorphicLayoutEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);
  return (
    <Part render={render}>
      {/* biome-ignore lint/a11y: an option or, in a grid, a gridcell; Biome reads no role from a conditional. */}
      <div
        data-slot="autocomplete-item"
        {...props}
        ref={refs}
        id={completionOptionId(id, list, index)}
        role={grid ? "gridcell" : "option"}
        aria-selected={highlighted}
        aria-haspopup={submenu ? "listbox" : undefined}
        data-highlighted={highlighted || undefined}
        onMouseMove={(e) => {
          onMouseMove?.(e);
          // A real move, not the list scrolling under a still pointer.
          if (!e.defaultPrevented && !highlighted && (e.movementX || e.movementY)) list.highlight(index);
        }}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) list.accept(index);
        }}
      />
    </Part>
  );
});

/**
 * The option that closes the list, after the others (a source's `closeOption`): highlighted and
 * picked as an `Item` is, and Enter on it closes the list as Escape does. Renders only while the
 * list has one. It goes after the `List`, outside its scroll, and the `List` owns it (`aria-owns`).
 */
export const CloseItem = forwardRef<HTMLDivElement, Omit<ItemProps, "index">>(function CloseItem({ onMouseDown, ...props }, ref) {
  const { list } = useList("CloseItem");
  if (!list.closeOption) return null;
  return (
    <Item
      data-slot="autocomplete-close"
      {...props}
      ref={ref}
      index={list.options.length}
      // Outside the list, a press keeps the text's focus all the same.
      onMouseDown={keepFocus(onMouseDown)}
    />
  );
});

/** Props for `Label`. */
export interface LabelProps extends PartProps<"span"> {
  /** The option whose label it shows, as `Autocomplete.List` gives it. */
  option: CompletionOption;
}

/** An option's label, with the part the query matched in `<mark>`s. */
export const Label = forwardRef<HTMLSpanElement, LabelProps>(function Label({ option, render, ...props }, ref) {
  const { completion, match } = option;
  const plain = completion.displayLabel !== undefined || !match.length;
  return (
    <Part render={render}>
      <span data-slot="autocomplete-label" {...props} ref={ref}>
        {plain ? (completion.displayLabel ?? completion.label) : highlighted(completion.label, match)}
      </span>
    </Part>
  );
});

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

/** Props for `Status`. */
export interface StatusProps extends PartProps<"div"> {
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
export const Status = forwardRef<HTMLDivElement, StatusProps>(function Status({ pending, empty, render, ...props }, ref) {
  const { list } = useList("Status");
  const content = list.options.length ? null : list.pending ? pending : empty;
  return (
    <Part render={render}>
      <div data-slot="autocomplete-status" data-pending={list.pending || undefined} {...props} ref={ref}>
        {content}
      </div>
    </Part>
  );
});

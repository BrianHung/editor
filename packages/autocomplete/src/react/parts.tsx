import { createContext, type ReactNode, useContext, useId, useLayoutEffect, useMemo, useRef } from "react";
import { keepFocus, Part, type PartProps } from "@editor-components/react";
import type { Completion, CompletionOption } from "@editor-components/autocomplete";
import { completionOptionId } from "#internal";
import type { UseAutocomplete } from "./use-autocomplete";
import { useCompletionList } from "./use-completion-list";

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

/** Gives the parts the list from `useAutocomplete`. */
export function Root<C extends Completion>({
  value,
  children,
}: {
  /** What `useAutocomplete()` returns, for the parts inside. */
  value: UseAutocomplete<C>;
  /** The parts. */
  children?: ReactNode;
}) {
  const id = useId();
  const context = useMemo((): Value => ({ list: value, id }), [value, id]);
  return <Context.Provider value={context}>{children}</Context.Provider>;
}

/** Props for `List`. */
export interface ListProps extends Omit<PartProps<"div">, "id" | "role"> {
  /** What a screen reader calls it: "Blocks", "People". A submenu is named by its option's label. */
  "aria-label": string;
}

/**
 * The listbox: while it is mounted, the text's `aria-controls` names it and its
 * `aria-activedescendant` points at the highlighted option, so focus stays in the text, and its
 * name is what announcements say ("Blocks, 12 results"). `aria-busy` and `data-pending` while a
 * source is answering. A press in it keeps the text's focus and selection.
 */
export function List({ onMouseDown, children, render, ...props }: ListProps) {
  const { list, id } = useList("List");
  const label = list.parent ? list.parent.completion.label : props["aria-label"];
  useCompletionList({ id, label });
  return (
    <Part render={render}>
      <div
        data-slot="autocomplete-list"
        {...props}
        aria-label={label}
        data-submenu={list.parent ? "" : undefined}
        id={id}
        role="listbox"
        aria-owns={list.closeOption ? completionOptionId(id, list, list.options.length) : undefined}
        aria-busy={list.pending || undefined}
        data-pending={list.pending || undefined}
        onMouseDown={keepFocus(onMouseDown)}
      >
        {children}
      </div>
    </Part>
  );
}

/** Props for `Group`. */
export interface GroupProps extends PartProps<"div"> {
  /** The section's heading, shown and naming the group. */
  label?: ReactNode;
  /** Props for the heading's element. */
  labelProps?: PartProps<"div">;
}

/** A section's options under its heading: `role="group"`, named by it. */
export function Group({ label, labelProps, children, render, ...props }: GroupProps) {
  const labelId = useId();
  return (
    <Part render={render}>
      <div data-slot="autocomplete-group" role="group" aria-labelledby={label ? labelId : undefined} {...props}>
        {label && (
          <GroupLabel {...labelProps} id={labelId}>
            {label}
          </GroupLabel>
        )}
        {children}
      </div>
    </Part>
  );
}

function GroupLabel({ render, ...props }: PartProps<"div">) {
  return (
    <Part render={render}>
      <div data-slot="autocomplete-group-label" role="presentation" {...props} />
    </Part>
  );
}

/** Props for `Item`. */
export interface ItemProps extends Omit<PartProps<"div">, "id" | "role"> {
  /** Its index in the list, from `groups`. */
  index: number;
}

/**
 * One option: `data-highlighted` and `aria-selected` while highlighted, scrolled into view then.
 * Moving the pointer onto it highlights it, and a click picks it. One with a `submenu` has
 * `aria-haspopup`, and a click shows its submenu in the list's place; the text's
 * `aria-activedescendant` follows into it. Mark hints in it (a shortcut, "Enter") `aria-hidden`,
 * so its name is its label.
 */
export function Item({ index, onMouseMove, onClick, render, ...props }: ItemProps) {
  const { list, id } = useList("Item");
  const ref = useRef<HTMLDivElement>(null);
  const highlighted = list.highlighted === index;
  const submenu = !!list.options[index]?.completion.submenu?.length;
  useLayoutEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);
  return (
    <Part render={render}>
      <div
        data-slot="autocomplete-item"
        {...props}
        ref={ref}
        id={completionOptionId(id, list, index)}
        role="option"
        aria-selected={highlighted}
        aria-haspopup={submenu ? "listbox" : undefined}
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
    </Part>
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
      // Outside the list, a press keeps the text's focus all the same.
      onMouseDown={keepFocus(onMouseDown)}
    />
  );
}

/** An option's label, with the part the query matched in `<mark>`s. */
export function Label({
  option,
  render,
  ...props
}: {
  /** The option whose label it shows, as `Autocomplete.List` gives it. */
  option: CompletionOption;
} & PartProps<"span">) {
  const { completion, match } = option;
  const plain = completion.displayLabel !== undefined || !match.length;
  return (
    <Part render={render}>
      <span data-slot="autocomplete-label" {...props}>
        {plain ? (completion.displayLabel ?? completion.label) : highlighted(completion.label, match)}
      </span>
    </Part>
  );
}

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

/**
 * Shown while a source is answering with nothing to show yet (`pending`), or when nothing matches
 * (`empty`). It is for the eye: the editor's own live region, on the page before the list opens,
 * says the count ("No results"). Render it beside the `List`, not in it: a listbox holds only
 * options and groups.
 */
export function Status({
  pending,
  empty,
  render,
  ...props
}: {
  /** Shown while a source is answering and nothing is listed yet. */
  pending?: ReactNode;
  /** Shown when nothing matches. */
  empty?: ReactNode;
} & PartProps<"div">) {
  const { list } = useList("Status");
  const content = list.options.length ? null : list.pending ? pending : empty;
  return (
    <Part render={render}>
      <div data-slot="autocomplete-status" data-pending={list.pending || undefined} {...props}>
        {content}
      </div>
    </Part>
  );
}

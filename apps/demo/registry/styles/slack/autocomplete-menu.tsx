// slack's copy of registry/autocomplete-menu.tsx, written by `npm run build:styles` from it and registry/styles/slack.ts: edit those.
"use client";

import { type CompletionOption, type CompletionSection, autocompletionOf } from "@editor-components/autocomplete";
import { Autocomplete, type CompletionGroup, useCompletionPreview, type UseAutocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { usePhrase, useTextDirection, type VirtualAnchor, useEditorState, useEditorView } from "@editor-components/react";
import { useIsomorphicLayoutEffect, useMergedRef } from "@editor-components/react/utils";
import { type ComponentProps, createContext, type CSSProperties, Fragment, type ReactNode, useContext, useMemo, useRef, useState, useEffect } from "react";
import { type MenuCompletion, MenuRow } from "@/registry/styles/slack/autocomplete-row";
import { menuItem } from "@/registry/styles/slack/editor-menu";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Where a menu opens: `AutocompleteMenu.Content`'s props, and what `MenuPlacement` sets for every one inside it. */
export interface MenuPlacementProps {
  /**
   * Which side of the line it opens on: below (`bottom`, the default) or above (`top`). A message box
   * at the bottom of its window opens its menus above. Either flips when there's no room.
   */
  side?: "top" | "bottom" | undefined;
  /** What it opens against, instead of the query's chip: the whole message box, or an element or anchor of the app's. */
  anchor?: Element | VirtualAnchor | null | undefined;
  /** The gap between the menu and what it opens against (negative overlaps it), in place of the style's. */
  sideOffset?: number | undefined;
  /** How far it moves along the line from its start (negative, back), in place of the style's. */
  alignOffset?: number | undefined;
  /** With `anchor`, only the side comes from it: along the line the menu stays at the chip. */
  followChip?: boolean | undefined;
  /**
   * A box it opens clear of: still at the query's chip along the line, but past the box's top or
   * bottom edge rather than over it. A menu above a message box's text sits above the whole box.
   */
  clearance?: Element | null | undefined;
  /** The region it stays inside, flipping and shrinking to fit it: a panel, a card. The viewport when unset. */
  collisionBoundary?: Element | null | undefined;
}

const Placement = createContext<MenuPlacementProps>({});

/**
 * Where every `AutocompleteMenu.Content` inside opens, unless it says otherwise, over an outer
 * `MenuPlacement`'s, prop by prop (a prop given as `undefined` clears the outer one's). `MessageComposer`
 * opens its menus above the box with it; a card keeps them inside itself with `collisionBoundary`.
 */
export function MenuPlacement({
  children,
  ...placement
}: MenuPlacementProps & {
  /** The menus it places, and anything around them. */
  children?: ReactNode | undefined;
}) {
  const outer = useContext(Placement);
  const { side, anchor, sideOffset, alignOffset, followChip, clearance, collisionBoundary } = { ...outer, ...placement };
  const value = useMemo(
    () => ({ side, anchor, sideOffset, alignOffset, followChip, clearance, collisionBoundary }),
    [side, anchor, sideOffset, alignOffset, followChip, clearance, collisionBoundary],
  );
  return <Placement.Provider value={value}>{children}</Placement.Provider>;
}

/** The chip's left and width, with `box`'s top and height: a menu on it opens at the chip, clear of the box. */
function clearOf(chip: VirtualAnchor, box: Element | VirtualAnchor): VirtualAnchor {
  return {
    contextElement: chip.contextElement ?? (box instanceof Element ? box : box.contextElement),
    getBoundingClientRect() {
      const c = chip.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      return new DOMRect(c.x, b.y, c.width, b.height);
    },
  };
}

/**
 * The gap to what a menu opens against, and its shift along the line: the popup's margins, so a
 * style sets them as classes (`cn-menu-gap`), and `sideOffset` and `alignOffset` take their place.
 */
export const menuGap = "cn-menu-gap data-[side=bottom]:mt-1 data-[side=top]:mb-1 ms-0";

/**
 * Where a menu at the query's `chip` opens, by its own `props` over the nearest `MenuPlacement`'s:
 * props for `EditorPopoverContent`, with the editor's `dir`, a `ref` for it, and the `style` that
 * sets a `sideOffset` or `alignOffset` given as a prop over the style's (`menuGap`). A `submenu` shows in the list's place: on the side the
 * list took, flipped or not, rather than flipping back to the preferred side because it is shorter.
 */
export function useMenuPlacement(props: MenuPlacementProps, { chip, submenu }: { chip: VirtualAnchor | null; submenu: boolean }) {
  const placed = useContext(Placement);
  const element = props.anchor ?? placed.anchor ?? null;
  // An anchor of its own opens the menu against it; the placement's may follow the chip along the line.
  const followChip = props.anchor ? props.followChip : (props.followChip ?? placed.followChip);
  const clearance = props.clearance ?? placed.clearance ?? null;
  const sideOffset = props.sideOffset ?? placed.sideOffset;
  const alignOffset = props.alignOffset ?? placed.alignOffset;
  // The text's direction, so the menu starts where the line does: at the chip's right edge in right-to-left text.
  const dir = useTextDirection();
  const anchor = useMemo(() => {
    if (element) return followChip && chip ? clearOf(chip, element) : element;
    return clearance && chip ? clearOf(chip, clearance) : chip;
  }, [element, followChip, clearance, chip]);

  const lengths: CSSProperties & { "--menu-gap"?: string; "--menu-shift"?: string } = {};
  if (sideOffset !== undefined) lengths["--menu-gap"] = `${sideOffset}px`;
  if (alignOffset !== undefined) lengths["--menu-shift"] = `${alignOffset}px`;

  const ref = useRef<HTMLDivElement>(null);
  const [kept, setKept] = useState<"top" | "bottom" | null>(null);
  // As the submenu commits, before the popup is placed again: where the list was placed.
  useIsomorphicLayoutEffect(() => {
    const placed = ref.current?.getAttribute("data-side");
    setKept(submenu && (placed === "top" || placed === "bottom") ? placed : null);
  }, [submenu]);

  return {
    ref,
    dir,
    anchor,
    side: (submenu && kept) || (props.side ?? placed.side ?? "bottom"),
    align: "start",
    sideOffset: 0,
    alignOffset: 0,
    // in place of the style's margins (menuGap), on whichever side it opens: the same margins, at the props' lengths
    offsets: cn(
      sideOffset !== undefined && "data-[side=bottom]:mt-(--menu-gap) data-[side=top]:mb-(--menu-gap)",
      alignOffset !== undefined && "ms-(--menu-shift)",
    ),
    style: lengths,
    collisionPadding: 8,
    collisionBoundary: props.collisionBoundary ?? placed.collisionBoundary ?? "clipping-ancestors",
    collisionAvoidance: { side: submenu && kept ? "none" : "flip", align: "shift", fallbackAxisSide: "none" },
  } as const;
}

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
  /** The menu's parts: a `Content`, or a popover of your own that reads `useAutocompleteMenu()`. */
  children?: ReactNode | undefined;
}

/**
 * The menu's state, for the parts inside: whether its trigger's list is open and has something to
 * show, which row the keys or the pointer highlight, and the completion list's ARIA (`Autocomplete.Root`).
 * It renders nothing: put `AutocompleteMenu.Content` in it, or a popover of your own that reads
 * `useAutocompleteMenu()`.
 */
function Root({ trigger, openWhenEmpty = false, openWhilePending = false, children }: AutocompleteMenuRootProps) {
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
    const from = autocompletionOf(state)?.from;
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

/** The part of a menu that scrolls: its list. */
/**
 * A section's heading, small and muted above its rows. A style can hold it at the list's top as
 * the list scrolls (`cn-autocomplete-menu-group`).
 */
const groupLabel = "pt-1.5 pb-1 text-xs leading-[1.2] static top-0 z-1 bg-transparent px-4 font-normal text-[light-dark(#454447,_#b9babd)] hidden [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pt-1.5 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 [:where([data-slot=autocomplete-group]:first-child)_&]:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:pb-1 cn-autocomplete-menu-group";

/** An item's index in the list, from the `List` that renders it. */
const ItemIndex = createContext<number | null>(null);
/** How many options a row of the list holds: more than one in a grid. */
const Columns = createContext(1);

/**
 * Opened by typing, so at once unless a style gives it a duration (`cn-editor-menu-enter`). It names
 * what a fade changes, so a duration never slides the list as it is placed.
 */
const typedOpen =
  "[transition-property:opacity,scale] origin-(--transform-origin) ease-out data-starting-style:scale-100 data-starting-style:opacity-0 motion-reduce:transition-none duration-0 cn-editor-menu-enter";

/** Props for `AutocompleteMenu.Content`. */
export interface AutocompleteMenuContentProps
  extends MenuPlacementProps,
    Omit<EditorPopoverContentProps, keyof MenuPlacementProps | "align" | "collisionAvoidance" | "collisionPadding" | "container"> {}

/**
 * The menu in your `Popover`, open while the menu shows: under the query's chip, its left edge
 * on the chip's, or where its props (or a `MenuPlacement` around it) say. Focus stays in the text, and
 * it shows at once, with no fade: the keys opened it, as a menu the keys open does. A
 * submenu shows on the side the list took. It is clear itself: put `AutocompleteMenu.Popup`, the
 * card, in it, and `AutocompleteMenu.Preview` beside it.
 */
function Content({
  side,
  anchor,
  sideOffset,
  alignOffset,
  followChip,
  clearance,
  collisionBoundary,
  className,
  style,
  ref,
  ...props
}: AutocompleteMenuContentProps) {
  const { list, open } = useAutocompleteMenuState("Content");
  const {
    ref: placed,
    dir,
    style: lengths,
    offsets,
    ...position
  } = useMenuPlacement({ side, anchor, sideOffset, alignOffset, followChip, clearance, collisionBoundary }, { chip: list.anchor, submenu: !!list.parent });
  const popupRef = useMergedRef(placed, ref);
  return (
    <Popover open={open} onOpenChange={(next) => !next && list.close()}>
      <EditorPopoverContent
        {...position}
        {...list.popupProps}
        data-slot="autocomplete-menu-content"
        ref={popupRef}
        dir={dir}
        initialFocus={false}
        finalFocus={false}
        role="presentation"
        // Clear, for the card inside.
        className={cn("relative block font-sans", menuGap, offsets, typedOpen, className)}
        style={typeof style === "function" ? style : { ...lengths, ...style }}
        {...props}
      />
    </Popover>
  );
}

/** Props for `AutocompleteMenu.Popup`. */
export interface AutocompleteMenuPopupProps extends ComponentProps<"div"> {
  /** Names the menu for a style, as `data-menu`: `"blocks"`, `"people"`. */
  menu?: string | undefined;
}

/**
 * The menu's card, in shadcn's popover colors: as tall as its rows up to 24rem,
 * its list scrolling with faded edges where a style fades them. Put it in `Content`, or in a
 * popover of your own. `data-slot="autocomplete-menu"`.
 */
function Popup({ menu, className, ref: forwarded, ...props }: AutocompleteMenuPopupProps) {
  const { setCard } = useAutocompleteMenuState("Popup");
  const ref = useMergedRef(setCard, forwarded);
  return (
    <div
      data-slot="autocomplete-menu"
      data-menu={menu}
      ref={ref}
      className={cn(
        "relative flex max-h-[min(var(--available-height),22rem)] flex-col overflow-hidden w-[min(32rem,var(--available-width))] [&:where(.style-slack_.cn-slack-narrow,_.style-slack_.cn-slack-narrow_*)]:max-h-[min(var(--available-height),_18rem)] [&:where(.style-slack_.cn-slack-shortcuts,_.style-slack_.cn-slack-shortcuts_*)]:max-h-[min(var(--available-height),_262px)] in-data-[slot=editor-menu-content]:rounded-[4px]",
        "bg-popover font-normal text-popover-foreground rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),_rgb(232_232_232_/_0.13)),_0_4px_12px_0_rgb(0_0_0_/_0.08)]",
        className,
      )}
      {...props}
    />
  );
}

/** Props for `AutocompleteMenu.List`. */
export interface AutocompleteMenuListProps<C extends MenuCompletion = MenuCompletion> extends Omit<Autocomplete.ListProps, "children"> {
  /**
   * Each option's `AutocompleteMenu.Item`, given the option: `(option) => <AutocompleteMenu.Item>…</AutocompleteMenu.Item>`.
   * Or the list's content, `AutocompleteMenu.Collection` and anything after it in the list's scroll
   * (a hint such as "Type to search"). Each option's icon, label, detail and shortcut by default.
   */
  children?: ((option: CompletionOption<C>) => ReactNode) | ReactNode | undefined;
}

/**
 * The listbox, scrolling: the options under their sections' headings, a line between sections,
 * or with `columns` a grid of them, which ↑ ↓ move through a row at a time and ← → an option.
 * The row the keys highlight is `data-focus-visible`, the one the pointer is on isn't, as in an
 * `EditorMenu`; both fill with `--accent`.
 */
function List<C extends MenuCompletion = MenuCompletion>({ children, onMouseMove, className, columns = 1, ...props }: AutocompleteMenuListProps<C>) {
  const { pointer, setPointer, arrowed } = useAutocompleteMenuState("List");
  return (
    <Columns.Provider value={columns}>
      <Autocomplete.List
        columns={columns}
        data-arrowed={(arrowed && !pointer) || undefined}
        onMouseMove={(e) => {
          if (e.movementX || e.movementY) setPointer(true);
          onMouseMove?.(e);
        }}
        className={cn(
          "editor-menu-scroll-fade min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] empty:p-0 py-2 px-0 editor-menu-scroll-fade-0 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:py-3 cn-autocomplete-menu-list",
          className,
        )}
        {...props}
      >
        {typeof children === "function" || children === undefined ? <Collection<C>>{children}</Collection> : children}
      </Autocomplete.List>
    </Columns.Provider>
  );
}

/** `options` in rows of `columns`, for a grid. */
const rowsOf = <T,>(options: readonly T[], columns: number): T[][] =>
  Array.from({ length: Math.ceil(options.length / columns) }, (_, i) => options.slice(i * columns, (i + 1) * columns));

/** One option's `Item`, as `children` renders it, or a `MenuRow`. */
function item<C extends MenuCompletion>(
  { option, index }: CompletionGroup<MenuCompletion>["options"][number],
  children: ((option: CompletionOption<C>) => ReactNode) | undefined,
) {
  return (
    <ItemIndex.Provider
      key={`${option.source}-${option.section?.name ?? ""}-${option.completion.id ?? option.completion.label}-${option.completion.detail ?? ""}`}
      value={index}
    >
      {children ? (
        // The list's completions are the sources' own; the app names their type, as for `useAutocomplete<C>()`.
        children(option as CompletionOption<C>)
      ) : (
        <Item>
          <MenuRow option={option} />
        </Item>
      )}
    </ItemIndex.Provider>
  );
}

/**
 * The options, in `List`: each section's under its heading, a line between sections, and a slow
 * source's `Pending` rows at the end of its section. `children` renders each option's `Item`.
 */
function Collection<C extends MenuCompletion = MenuCompletion>({
  children,
}: {
  /** What each option's item holds; a `MenuRow` when unset. */
  children?: ((option: CompletionOption<C>) => ReactNode) | undefined;
}) {
  const { list, pending } = useAutocompleteMenuState("Collection");
  const columns = useContext(Columns);
  // A heading is the source's English, as the editor's phrases key it: put in its words here.
  const say = usePhrase();
  const groups = list.groups.map((group) => ({ section: group.section, options: group.options, pending: false }));
  if (pending && list.pending) {
    const found = groups.findIndex((g) => g.section?.name === pending.section.name);
    const group = groups[found];
    if (group) groups[found] = { ...group, pending: true };
    else {
      const rank = pending.section.rank ?? 1e9;
      const before = groups.findIndex((g) => (g.section?.rank ?? 1e9) > rank);
      groups.splice(before < 0 ? groups.length : before, 0, { section: pending.section, options: [], pending: true });
    }
  }
  return groups.map((group, i) => (
    <Fragment key={group.section?.name ?? ""}>
      {i > 0 && <div aria-hidden data-slot="autocomplete-menu-separator" className="my-1 block mx-[calc(0px_*_-1)] h-0 bg-transparent mt-0 mb-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mt-2 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:mb-2" />}
      <Autocomplete.Group
        className={columns > 1 ? "cn-autocomplete-menu-group-item-spacing grid gap-0" : "cn-autocomplete-menu-group-2 flex flex-col gap-0"}
        style={columns > 1 ? { gridTemplateColumns: `repeat(${columns}, max-content)` } : undefined}
      >
        {group.section && <Autocomplete.GroupLabel className={groupLabel}>{say(group.section.name)}</Autocomplete.GroupLabel>}
        {columns > 1
          ? rowsOf(group.options, columns).map((row) => (
              <Autocomplete.Row key={row[0]?.index} className="col-span-full grid grid-cols-subgrid">
                {row.map((entry) => item(entry, children))}
              </Autocomplete.Row>
            ))
          : group.options.map((entry) => item(entry, children))}
        {group.pending && pending?.rows}
      </Autocomplete.Group>
    </Fragment>
  ));
}

/** Props for `AutocompleteMenu.Item`. */
export type AutocompleteMenuItemProps = Omit<Autocomplete.ItemProps, "index">;

/**
 * One option's row, in `List`'s `children`: highlighted by the keys or the pointer, picked by a click.
 * Its content is yours: `MenuRow`, or a row of your own.
 */
function Item({ className, ...props }: AutocompleteMenuItemProps) {
  const { list, pointer } = useAutocompleteMenuState("Item");
  const index = useContext(ItemIndex);
  if (index === null) throw new Error("<AutocompleteMenu.Item> must be rendered by <AutocompleteMenu.List>.");
  return (
    <Autocomplete.Item
      data-focus-visible={(!pointer && index === list.highlighted) || undefined}
      className={cn(menuItem, className)}
      {...props}
      index={index}
    />
  );
}

const status = "flex flex-none flex-col justify-center empty:hidden min-h-8 text-[light-dark(#454447,_#b9babd)] my-2 mx-0 px-4 text-[length:15px] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:my-3 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:px-6 leading-(--text-sm--line-height) cn-autocomplete-menu-status";

/** Shown when nothing matches, after `List`: "No results". Needs `openWhenEmpty` on the `Root`. */
function Empty({ className, children, ...props }: ComponentProps<"div">) {
  useAutocompleteMenuState("Empty");
  return <Autocomplete.Status data-slot="autocomplete-menu-empty" className={cn(status, className)} {...props} empty={children} />;
}

/** Props for `AutocompleteMenu.Pending`. */
export interface AutocompleteMenuPendingProps extends ComponentProps<"div"> {
  /** The section a slow source answers in: its rows show there, under the last answer's, rather than after the list. */
  section?: CompletionSection | undefined;
}

/**
 * Shown while a source is answering: after `List` while nothing is listed yet, or, with `section`,
 * at the end of that section: `<MenuSkeleton />`. Needs `openWhilePending` on the `Root`.
 */
function Pending({ section, className, children, ...props }: AutocompleteMenuPendingProps) {
  const { setPending } = useAutocompleteMenuState("Pending");
  useIsomorphicLayoutEffect(() => {
    if (!section) return;
    setPending({ section, rows: children });
    return () => setPending(null);
  }, [section, children, setPending]);
  if (section) return null;
  return <Autocomplete.Status data-slot="autocomplete-menu-pending" className={cn(status, className)} {...props} pending={children} />;
}

/**
 * Below the list, outside its scroll, with a line over it: a `CloseItem`, or anything of yours
 * (`useAutocompleteMenu().close` closes the list). Hidden while it has nothing to show.
 */
function Footer({ className, ...props }: ComponentProps<"div">) {
  const { bare } = useAutocompleteMenuState("Footer");
  return (
    <div
      data-slot="autocomplete-menu-footer"
      className={cn("flex-none border-t empty:hidden border-transparent py-2 px-0 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:py-3", bare && "border-t-0", className)}
      {...props}
    />
  );
}

/** Props for `AutocompleteMenu.CloseItem`. */
export interface AutocompleteMenuCloseItemProps extends AutocompleteMenuItemProps {
  /** A key at the row's end: `esc`. */
  hint?: ReactNode | undefined;
}

/**
 * The row of the option that closes the list, where its source sets `closeOption`, in `Footer`:
 * alone while nothing matches. "Close menu", and `esc` at its end. Nothing without `closeOption`.
 */
function CloseItem({ hint, className, children, onMouseMove, ...props }: AutocompleteMenuCloseItemProps) {
  const { list, pointer, setPointer } = useAutocompleteMenuState("CloseItem");
  return (
    <Autocomplete.CloseItem
      data-slot="autocomplete-menu-close-item"
      data-focus-visible={(!pointer && list.highlighted === list.options.length) || undefined}
      onMouseMove={(e) => {
        if (e.movementX || e.movementY) setPointer(true);
        onMouseMove?.(e);
      }}
      className={cn(menuItem, className)}
      {...props}
    >
      <span className="flex-1 truncate">{children}</span>
      {hint && (
        <kbd aria-hidden className="ml-auto flex-none font-sans text-xs text-[light-dark(#454447,_#b9babd)] cn-autocomplete-menu-close-item-kbd">
          {hint}
        </kbd>
      )}
    </Autocomplete.CloseItem>
  );
}

/**
 * The highlighted option's `preview`, beside the card and centered on its row, where a style shows
 * previews (`cn-autocomplete-menu-preview`). Put it beside `Popup`, in `Content`. It waits for the
 * first move through the rows, by the arrows or the pointer: a menu just opened
 * shows only its rows.
 */
function Preview({ className, style, ...props }: ComponentProps<"div">) {
  const { list, open, card } = useAutocompleteMenuState("Preview");
  const { preview, top } = useCompletionPreview(card, { open, highlighted: list.highlighted, preview: list.highlightedOption?.completion.preview });
  if (!preview || top === null) return null;
  return (
    <div
      aria-hidden
      data-slot="autocomplete-menu-preview"
      className={cn(
        "absolute left-[calc(100%+0.5rem)] w-60 -translate-y-1/2 border bg-popover p-2 text-popover-foreground hidden border-transparent rounded-[6px] [border-width:0px] [box-shadow:0_0_0_1px_light-dark(rgb(29_28_29_/_0.13),rgb(232_232_232_/_0.13)),0_4px_12px_0_rgb(0_0_0_/_0.08)] in-data-[slot=editor-menu-content]:rounded-[4px]",
        className,
      )}
      style={{ ...style, top }}
      {...props}
    >
      {preview}
    </div>
  );
}

/** Props for `AutocompleteMenu`. */
export interface AutocompleteMenuProps<C extends MenuCompletion = MenuCompletion>
  extends Pick<AutocompleteMenuRootProps, "trigger">,
    Omit<AutocompleteMenuPopupProps, "aria-label" | "children"> {
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  /** A row's content, for completions of your own; by default its icon, label, detail and shortcut (`MenuRow`). */
  children?: ((option: CompletionOption<C>) => ReactNode) | undefined;
}

/**
 * The open completion list under the query's chip, its parts arranged as most menus are: the
 * card, its rows under their sections, and the highlighted row's preview beside it. It closes when
 * nothing matches. For an empty state, rows while a slow source searches, a footer, another popover
 * or another placement, arrange the parts yourself:
 *
 * ```tsx
 * <AutocompleteMenu.Root trigger="/" openWhenEmpty>
 *   <AutocompleteMenu.Content>
 *     <AutocompleteMenu.Popup menu="blocks">
 *       <AutocompleteMenu.List aria-label="Blocks">{(option) => <AutocompleteMenu.Item><MenuRow option={option} /></AutocompleteMenu.Item>}</AutocompleteMenu.List>
 *       <AutocompleteMenu.Empty>No results</AutocompleteMenu.Empty>
 *     </AutocompleteMenu.Popup>
 *     <AutocompleteMenu.Preview />
 *   </AutocompleteMenu.Content>
 * </AutocompleteMenu.Root>
 * ```
 */
function Menu<C extends MenuCompletion = MenuCompletion>({ "aria-label": label, trigger, className, children, ...props }: AutocompleteMenuProps<C>) {
  return (
    <Root trigger={trigger}>
      <Content>
        <Popup className={className} {...props}>
          <List<C> aria-label={label}>{(option) => <Item>{children ? children(option) : <MenuRow option={option} />}</Item>}</List>
        </Popup>
        <Preview />
      </Content>
    </Root>
  );
}

/** The completion list's menu, ready-made (`<AutocompleteMenu aria-label="Blocks" trigger="/" />`), and its parts. */
export const AutocompleteMenu = Object.assign(Menu, { Root, Content, Popup, List, Collection, Item, Empty, Pending, Footer, CloseItem, Preview });

"use client";

import { Popover } from "@base-ui/react/popover";
import { autocompleteOf, type Completion, type CompletionSection, type CompletionOption } from "@editor-components/autocomplete";
import { Autocomplete, type CompletionGroup, type UseAutocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { useEditorState, useEditorView, useIsomorphicLayoutEffect, useMergedRef, usePortalContainer, type VirtualAnchor } from "@editor-components/react";
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  Fragment,
  forwardRef,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { menuEnter, menuItem, tokenPx, useMenuScope, useScrollFade } from "@/components/ui/editor-menu";
import { cn } from "@/lib/utils";

/** The part of a menu that scrolls: its list. */
const scrollingList = (menu: HTMLElement) => menu.querySelector<HTMLElement>("[data-slot=autocomplete-list]");

/** Where a menu opens: `AutocompleteMenu.Positioner`'s props, and what `MenuPlacement` sets for every one inside it. */
export interface MenuPlacementProps {
  /**
   * Which side of the line it opens on: below (`bottom`, the default) or above (`top`). A message box
   * at the bottom of its window opens its menus above. Either flips when there's no room.
   */
  side?: "top" | "bottom" | undefined;
  /** What it opens against, instead of the query's chip: the whole message box, or an element or anchor of the app's. */
  anchor?: Element | VirtualAnchor | null | undefined;
  /** The gap between the menu and what it opens against (negative overlaps it); --editor-menu-trigger-gap by default. */
  sideOffset?: number | undefined;
  /** How far it moves along the line from its start (negative, back); --editor-menu-trigger-shift by default. */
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
 * Where every `AutocompleteMenu.Positioner` inside opens, unless it says otherwise, over an outer
 * `MenuPlacement`'s, prop by prop (a prop given as `undefined` clears the outer one's). `MessageComposer`
 * opens its menus above the box with it; a card keeps them inside itself with `collisionBoundary`.
 */
export function MenuPlacement({ children, ...placement }: MenuPlacementProps & { children?: ReactNode | undefined }) {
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

/** A completion as a menu row shows it: an icon, a shortcut, a badge and a preview, beside `Completion`'s label and detail. */
export interface MenuCompletion extends Completion {
  /** The row's icon, before its label. */
  icon?: ReactNode | undefined;
  /**
   * Keys that do the same, shown at the row's end where a style shows them: one string as it is
   * typed (`#`, `1.`), or a list of keys, each in its own box (`["⌘", "⌥", "1"]`).
   */
  shortcut?: string | readonly string[] | undefined;
  /** A word after the label in a pill: "New", "Beta". */
  badge?: string | undefined;
  /** What picking it does, when not what its label says: "Turn into", after the label and muted in every look. */
  action?: string | undefined;
  /** Shown beside the menu while the row is highlighted, where a style shows previews. */
  preview?: ReactNode | undefined;
  /** Tells the row from another with the same label and detail, as React's key: a block's insert and its Turn into. */
  id?: string | undefined;
}

/** A row's shortcut: one string as typed, or each key in its own `<kbd>`, which a style can box. Hidden from the option's name, which is its label. */
function Shortcut({ keys }: { keys: string | readonly string[] }) {
  return (
    <kbd
      aria-hidden
      data-slot="shortcut"
      className="ml-auto flex flex-none gap-(--editor-menu-shortcut-gap) [font-weight:var(--editor-menu-shortcut-weight)] font-sans text-(length:--editor-menu-shortcut-size) text-[var(--editor-menu-shortcut-color,var(--editor-menu-muted))] tracking-(--editor-menu-shortcut-tracking) [display:var(--editor-menu-shortcut-display)]"
    >
      {typeof keys === "string"
        ? keys
        : keys.map((key, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
            <kbd key={i} className="font-[inherit]">
              {key}
            </kbd>
          ))}
    </kbd>
  );
}

/** A completion's label with the part the query matched in `<mark>`s, colored by --editor-menu-match-*. */
export const MenuLabel = forwardRef<ComponentRef<typeof Autocomplete.Label>, ComponentProps<typeof Autocomplete.Label>>(function MenuLabel(
  { className, ...props },
  ref,
) {
  return (
    <Autocomplete.Label
      ref={ref}
      {...props}
      className={cn(
        "[&_mark]:bg-(--editor-menu-match-background) [&_mark]:font-(--editor-menu-match-weight) [&_mark]:text-(--editor-menu-match-color)",
        className,
      )}
    />
  );
});

/** `text` with the first run that matches `query` in a `<mark>`, colored by --editor-menu-match-*: for text that isn't a completion's label. */
export function Match({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark data-slot="match" className="bg-(--editor-menu-match-background) font-(--editor-menu-match-weight) text-(--editor-menu-match-color)">
        {text.slice(at, at + query.length)}
      </mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** "Enter", on the highlighted row only, where a style shows it (--editor-menu-enter-display). */
export function EnterHint() {
  return (
    <kbd
      aria-hidden
      className="ml-auto hidden flex-none rounded-[4px] bg-editor-menu-enter-background px-1 font-sans text-[13px] text-editor-menu-enter-foreground leading-[21px] group-data-highlighted/item:[display:var(--editor-menu-enter-display)]"
    >
      Enter
    </kbd>
  );
}

/** A word after a row's label in a pill: "New", "Agent". */
export function MenuBadge({ children }: { children: ReactNode }) {
  return (
    <span
      data-slot="badge"
      className="flex-none rounded-[var(--editor-menu-badge-radius,4px)] bg-[var(--editor-menu-badge-background,var(--editor-menu-highlight))] px-[var(--editor-menu-badge-padding-x,4px)] py-[var(--editor-menu-badge-padding-y,2px)] font-medium text-[length:var(--editor-menu-badge-size,11px)] text-[var(--editor-menu-badge-foreground,var(--editor-accent))] leading-none"
    >
      {children}
    </span>
  );
}

/** A row's icon, label (with the match marked), detail, badge and shortcut. */
export function MenuRow({ option }: { option: CompletionOption<MenuCompletion> }) {
  const { icon, detail, shortcut, badge, action } = option.completion;
  return (
    <>
      {icon && (
        <span
          aria-hidden
          className="flex size-[var(--editor-menu-item-icon-size,var(--editor-menu-icon-glyph-size))] flex-none items-center justify-center text-editor-menu-icon-foreground group-data-highlighted/item:text-[var(--editor-menu-icon-highlight-foreground,inherit)]"
        >
          {icon}
        </span>
      )}
      <span className="flex min-w-0 flex-1 items-center gap-(--editor-menu-description-gap)">
        <MenuLabel option={option} className="truncate" />
        {action && <span className="flex-none text-editor-menu-muted"> · {action}</span>}
        {detail && (
          <span className="flex-none text-[length:var(--editor-menu-detail-size,inherit)] text-editor-menu-muted [display:var(--editor-menu-description-display)]">
            {detail}
          </span>
        )}
        {badge && <MenuBadge>{badge}</MenuBadge>}
      </span>
      {shortcut && <Shortcut keys={shortcut} />}
    </>
  );
}

/**
 * Rows standing in for results a source is still searching for: an icon and a line of text each,
 * of different lengths, in --editor-menu-skeleton.
 */
export function MenuSkeleton({ rows = [0.55, 0.9, 0.7] }: { rows?: readonly number[] | undefined }) {
  return (
    <div data-slot="menu-skeleton" aria-hidden className="flex flex-col gap-(--editor-menu-item-spacing)">
      {rows.map((width, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows don't move.
          key={i}
          className="flex h-[var(--editor-menu-skeleton-height,calc(var(--editor-menu-item-height)+6px))] items-center gap-(--editor-menu-item-gap) px-(--editor-menu-item-padding-x)"
        >
          <span className="flex w-[var(--editor-menu-item-icon-size,var(--editor-menu-icon-glyph-size))] flex-none justify-center">
            <span className="h-[18px] w-4 rounded-[5px] bg-[var(--editor-menu-skeleton,light-dark(rgb(0_0_0/0.06),rgb(255_255_255/0.055)))]" />
          </span>
          <span
            className="h-3.5 rounded-[5px] bg-[var(--editor-menu-skeleton,light-dark(rgb(0_0_0/0.06),rgb(255_255_255/0.055)))]"
            style={{ width: `${width * 100}%`, maxWidth: "calc(100% - 2.5rem)" }}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * A section's heading: --editor-menu-group-label-padding (the first section's,
 * --editor-menu-first-group-label-padding), and, where --editor-menu-group-label-position is sticky,
 * held at the list's top over --editor-menu-group-label-background as the list scrolls.
 */
const groupLabel =
  "p-[var(--editor-menu-group-label-padding,var(--editor-menu-group-label-padding-top,6px)_var(--editor-menu-item-padding-x)_4px)] in-[[data-slot=autocomplete-group]:first-child]:p-[var(--editor-menu-first-group-label-padding,var(--editor-menu-group-label-padding,var(--editor-menu-group-label-padding-top,6px)_var(--editor-menu-item-padding-x)_4px))] [position:var(--editor-menu-group-label-position,static)] top-0 z-1 bg-[var(--editor-menu-group-label-background,transparent)] [font-weight:var(--editor-menu-group-label-weight)] text-(length:--editor-menu-group-label-size) text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))] leading-[var(--editor-menu-group-label-line-height,1.2)] [display:var(--editor-menu-group-label-display)]";

/** Rows a slow source's section shows while it searches, from `AutocompleteMenu.Pending` with a `section`. */
interface PendingRows {
  section: CompletionSection;
  rows: ReactNode;
}

interface MenuState {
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

const MenuContext = createContext<MenuState | null>(null);

function useMenu(part: string): MenuState {
  const value = useContext(MenuContext);
  if (!value) throw new Error(`<AutocompleteMenu.${part}> must be inside <AutocompleteMenu.Root>.`);
  return value;
}

/** An item's index in the list, from the `List` that renders it. */
const ItemIndex = createContext<number | null>(null);
/** How many options a row of the list holds: more than one in a grid. */
const Columns = createContext(1);

/**
 * The menu from the nearest `AutocompleteMenu.Root`, for a popover of your own: `open` is whether it
 * shows (its trigger's list is open and has something to show), and the rest is `useAutocomplete()`'s:
 * `anchor` at the query, `popupProps` for the popup, `close()` for `onOpenChange`.
 */
export function useAutocompleteMenu<C extends MenuCompletion = MenuCompletion>(): UseAutocomplete<C> {
  const { list, open } = useMenu("Root");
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
    (): MenuState => ({ list: drawn, open, bare, pointer, setPointer, arrowed, pending, setPending, card, setCard }),
    [drawn, open, bare, pointer, arrowed, pending, card],
  );
  return (
    <MenuContext.Provider value={value}>
      <Autocomplete.Root value={drawn}>{children}</Autocomplete.Root>
    </MenuContext.Provider>
  );
}

/** Props for `AutocompleteMenu.Positioner`. */
export interface AutocompleteMenuPositionerProps extends MenuPlacementProps {
  /** Classes for the popup the menu's card and preview sit in. */
  className?: string | undefined;
  /** The card (`Popup`) and, beside it, `Preview`. */
  children?: ReactNode | undefined;
}

/**
 * The menu in a Base UI popover, open while the menu shows: under the query's chip, its left edge on
 * the chip's, or where its props (or a `MenuPlacement` around it) say. Focus stays in the text. A
 * submenu shows on the side the list took. Put `AutocompleteMenu.Popup` in it, and
 * `AutocompleteMenu.Preview` beside it.
 */
function Positioner({ className, children, ...props }: AutocompleteMenuPositionerProps) {
  const { list, open } = useMenu("Positioner");
  const view = useEditorView();
  const container = usePortalContainer();
  const placed = useContext(Placement);
  const element = props.anchor ?? placed.anchor ?? null;
  // An anchor of its own opens the menu against it; the placement's may follow the chip along the line.
  const followChip = props.anchor ? props.followChip : (props.followChip ?? placed.followChip);
  const clearance = props.clearance ?? placed.clearance ?? null;
  const sideOffset = props.sideOffset ?? placed.sideOffset;
  const alignOffset = props.alignOffset ?? placed.alignOffset;
  const chip = list.anchor;
  const anchor = useMemo(() => {
    if (element) return followChip && chip ? clearOf(chip, element) : element;
    return clearance && chip ? clearOf(chip, clearance) : chip;
  }, [element, followChip, clearance, chip]);

  // A submenu shows in the list's place: on the side the list took, flipped or not, rather than
  // flipping back to the preferred side because it is shorter.
  const positioner = useRef<HTMLDivElement>(null);
  const inSubmenu = !!list.parent;
  const [kept, setKept] = useState<"top" | "bottom" | null>(null);
  // As the submenu commits, before the positioner places it again: where the list was placed.
  useIsomorphicLayoutEffect(() => {
    const placed = positioner.current?.getAttribute("data-side");
    setKept(inSubmenu && (placed === "top" || placed === "bottom") ? placed : null);
  }, [inSubmenu]);

  return (
    <Popover.Root open={open} onOpenChange={(next) => !next && list.close()}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          ref={positioner}
          anchor={anchor}
          side={(inSubmenu && kept) || (props.side ?? placed.side ?? "bottom")}
          align="start"
          sideOffset={sideOffset ?? (() => tokenPx(view?.dom, "--editor-menu-trigger-gap", 4))}
          alignOffset={alignOffset ?? (() => tokenPx(view?.dom, "--editor-menu-trigger-shift", 0))}
          collisionPadding={8}
          collisionBoundary={props.collisionBoundary ?? placed.collisionBoundary ?? "clipping-ancestors"}
          collisionAvoidance={{ side: inSubmenu && kept ? "none" : "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup
            {...list.popupProps}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            className={cn("relative font-editor outline-none", menuEnter, className)}
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Props for `AutocompleteMenu.Popup`. */
export interface AutocompleteMenuPopupProps extends ComponentProps<"div"> {
  /** Names the menu for a style, as `data-menu`: `"blocks"`, `"people"`. */
  menu?: string | undefined;
}

/**
 * The menu's card, by the --editor-menu-* tokens: as tall as its rows up to --editor-menu-max-height,
 * its list scrolling with faded edges where a style fades them. Put it in `Positioner`, or in a
 * popover of your own. `data-slot="autocomplete-menu"`.
 */
const Popup = forwardRef<HTMLDivElement, AutocompleteMenuPopupProps>(function Popup({ menu, className, style, ...props }, forwarded) {
  const { setCard } = useMenu("Popup");
  const scope = useMenuScope(menu);
  const fade = useScrollFade(scrollingList);
  const ref = useMergedRef(useMergedRef(setCard, fade), forwarded);
  // The box around the card keeps the menu tokens around it, whichever popover holds it, for the card's own (`useMenuScope`).
  return (
    <div className="contents" style={scope.outer}>
      <div
        data-slot="autocomplete-menu"
        data-menu={menu}
        {...props}
        ref={ref}
        style={{ ...scope.inner, ...style }}
        className={cn(
          "relative flex max-h-[min(var(--available-height),var(--editor-menu-max-height,22rem))] w-[min(var(--editor-menu-width),var(--available-width))] flex-col overflow-hidden",
          "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background [font-weight:var(--editor-menu-font-weight)] text-editor-menu-foreground shadow-editor-menu",
          className,
        )}
      />
    </div>
  );
});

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
 * The row the keys highlight is `data-focus-visible` (--editor-menu-highlight), the one the pointer
 * is on isn't (--editor-menu-hover), as in an `EditorMenu`.
 */
function List<C extends MenuCompletion = MenuCompletion>({ children, onMouseMove, className, columns = 1, ...props }: AutocompleteMenuListProps<C>) {
  const { pointer, setPointer, arrowed } = useMenu("List");
  return (
    <Columns.Provider value={columns}>
      <Autocomplete.List
        {...props}
        columns={columns}
        data-arrowed={(arrowed && !pointer) || undefined}
        onMouseMove={(e) => {
          if (e.movementX || e.movementY) setPointer(true);
          onMouseMove?.(e);
        }}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) [scrollbar-width:thin] empty:p-0",
          className,
        )}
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
function Collection<C extends MenuCompletion = MenuCompletion>({ children }: { children?: ((option: CompletionOption<C>) => ReactNode) | undefined }) {
  const { list, pending } = useMenu("Collection");
  const columns = useContext(Columns);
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
      {i > 0 && (
        <div
          aria-hidden
          data-slot="menu-separator"
          className="mx-[var(--editor-menu-separator-inset,calc(var(--editor-menu-padding-inline)*-1))] mt-(--editor-menu-separator-margin) mb-[var(--editor-menu-separator-margin-after,var(--editor-menu-separator-margin))] h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator [display:var(--editor-menu-separator-display)]"
        />
      )}
      <Autocomplete.Group
        className={columns > 1 ? "grid gap-(--editor-menu-item-spacing)" : "flex flex-col gap-(--editor-menu-item-spacing)"}
        style={columns > 1 ? { gridTemplateColumns: `repeat(${columns}, max-content)` } : undefined}
      >
        {group.section && <Autocomplete.GroupLabel className={groupLabel}>{group.section.name}</Autocomplete.GroupLabel>}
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
const Item = forwardRef<ComponentRef<typeof Autocomplete.Item>, AutocompleteMenuItemProps>(function Item({ className, ...props }, ref) {
  const { list, pointer } = useMenu("Item");
  const index = useContext(ItemIndex);
  if (index === null) throw new Error("<AutocompleteMenu.Item> must be rendered by <AutocompleteMenu.List>.");
  return (
    <Autocomplete.Item
      ref={ref}
      {...props}
      index={index}
      data-focus-visible={(!pointer && index === list.highlighted) || undefined}
      className={cn(menuItem, className)}
    />
  );
});

const status =
  "my-(--editor-menu-padding-block) mx-(--editor-menu-padding-inline) flex min-h-(--editor-menu-item-height) flex-none flex-col justify-center px-(--editor-menu-item-padding-x) text-(length:--editor-menu-font-size) text-editor-menu-muted empty:hidden";

/** Shown when nothing matches, after `List`: "No results". Needs `openWhenEmpty` on the `Root`. */
const Empty = forwardRef<HTMLDivElement, ComponentProps<"div">>(function Empty({ className, children, ...props }, ref) {
  useMenu("Empty");
  return <Autocomplete.Status ref={ref} {...props} empty={children} className={cn(status, className)} />;
});

/** Props for `AutocompleteMenu.Pending`. */
export interface AutocompleteMenuPendingProps extends ComponentProps<"div"> {
  /** The section a slow source answers in: its rows show there, under the last answer's, rather than after the list. */
  section?: CompletionSection | undefined;
}

/**
 * Shown while a source is answering: after `List` while nothing is listed yet, or, with `section`,
 * at the end of that section: `<MenuSkeleton />`. Needs `openWhilePending` on the `Root`.
 */
const Pending = forwardRef<HTMLDivElement, AutocompleteMenuPendingProps>(function Pending({ section, className, children, ...props }, ref) {
  const { setPending } = useMenu("Pending");
  useIsomorphicLayoutEffect(() => {
    if (!section) return;
    setPending({ section, rows: children });
    return () => setPending(null);
  }, [section, children, setPending]);
  if (section) return null;
  return <Autocomplete.Status ref={ref} {...props} pending={children} className={cn(status, className)} />;
});

/**
 * Below the list, outside its scroll, with a line over it: a `CloseItem`, or anything of yours
 * (`useAutocompleteMenu().close` closes the list). Hidden while it has nothing to show.
 */
const Footer = forwardRef<HTMLDivElement, ComponentProps<"div">>(function Footer({ className, ...props }, ref) {
  const { bare } = useMenu("Footer");
  return (
    <div
      ref={ref}
      data-slot="autocomplete-menu-footer"
      {...props}
      className={cn(
        "flex-none border-editor-menu-separator border-t-[length:var(--editor-menu-footer-border-width,1px)] py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) empty:hidden",
        bare && "border-t-0",
        className,
      )}
    />
  );
});

/** Props for `AutocompleteMenu.CloseItem`. */
export interface AutocompleteMenuCloseItemProps extends AutocompleteMenuItemProps {
  /** A key at the row's end: `esc`. */
  hint?: ReactNode | undefined;
}

/**
 * The row of the option that closes the list, where its source sets `closeOption`, in `Footer`:
 * alone while nothing matches. "Close menu", and `esc` at its end. Nothing without `closeOption`.
 */
const CloseItem = forwardRef<ComponentRef<typeof Autocomplete.CloseItem>, AutocompleteMenuCloseItemProps>(function CloseItem(
  { hint, className, children, onMouseMove, ...props },
  ref,
) {
  const { list, pointer, setPointer } = useMenu("CloseItem");
  return (
    <Autocomplete.CloseItem
      ref={ref}
      {...props}
      data-focus-visible={(!pointer && list.highlighted === list.options.length) || undefined}
      onMouseMove={(e) => {
        if (e.movementX || e.movementY) setPointer(true);
        onMouseMove?.(e);
      }}
      className={cn(menuItem, className)}
    >
      <span className="flex-1 truncate">{children}</span>
      {hint && (
        <kbd aria-hidden className="ml-auto flex-none font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted">
          {hint}
        </kbd>
      )}
    </Autocomplete.CloseItem>
  );
});

/**
 * The highlighted option's `preview`, beside the card and centered on its row, where a style shows
 * previews (--editor-menu-preview-display). Put it beside `Popup`, in `Positioner`. It waits for the
 * first move through the rows, by the arrows or the pointer, as Notion's does: a menu just opened
 * shows only its rows.
 */
const Preview = forwardRef<HTMLDivElement, ComponentProps<"div">>(function Preview({ className, ...props }, ref) {
  const { list, open, card } = useMenu("Preview");
  const highlighted = list.highlighted;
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
    if (!open || !card) return;
    const move = () => setMoved(true);
    card.addEventListener("pointermove", move, { once: true });
    return () => card.removeEventListener("pointermove", move);
  }, [open, card]);
  const preview = open && moved ? list.highlightedOption?.completion.preview : undefined;
  // The highlighted row's middle, from the card's top, for the preview to center on.
  const [middle, setMiddle] = useState<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the highlight moves.
  useIsomorphicLayoutEffect(() => {
    if (!preview) return;
    let frame = 0;
    const place = () => {
      const row = card?.querySelector<HTMLElement>("[data-slot=autocomplete-item][data-highlighted]");
      const box = card?.getBoundingClientRect();
      // The popup mounts a frame after the list opens: look again then.
      if (!row || !box) {
        frame = requestAnimationFrame(place);
        return;
      }
      const r = row.getBoundingClientRect();
      setMiddle(r.top + r.height / 2 - box.top);
    };
    place();
    const el = card?.querySelector("[data-slot=autocomplete-list]");
    el?.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      el?.removeEventListener("scroll", place);
    };
  }, [preview, highlighted, card]);
  if (!preview || middle === null) return null;
  return (
    <div
      ref={ref}
      aria-hidden
      data-slot="menu-preview"
      {...props}
      className={cn(
        "absolute left-[calc(100%+var(--editor-menu-preview-gap,0.5rem))] w-[var(--editor-menu-preview-width,15rem)] -translate-y-1/2 rounded-[var(--editor-menu-preview-radius,var(--editor-menu-radius))] border-[length:var(--editor-menu-preview-border-width,var(--editor-menu-border-width))] border-editor-menu-border bg-[var(--editor-menu-preview-background,var(--editor-menu-background))] p-[var(--editor-menu-preview-padding,0.5rem)] text-[var(--editor-menu-preview-foreground,var(--editor-menu-foreground))] [box-shadow:var(--editor-menu-preview-shadow,var(--editor-menu-shadow))] [display:var(--editor-menu-preview-display,none)]",
        className,
      )}
      style={{ top: middle }}
    >
      {preview}
    </div>
  );
});

/** Props for `AutocompleteMenu`. */
export interface AutocompleteMenuProps<C extends MenuCompletion = MenuCompletion> extends Pick<AutocompleteMenuRootProps, "trigger"> {
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  /** Names the menu for a style, as `data-menu`: `"blocks"`, `"people"`. */
  menu?: string | undefined;
  /** Classes for the card. */
  className?: string | undefined;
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
 *   <AutocompleteMenu.Positioner>
 *     <AutocompleteMenu.Popup menu="blocks">
 *       <AutocompleteMenu.List aria-label="Blocks">{(option) => <AutocompleteMenu.Item><MenuRow option={option} /></AutocompleteMenu.Item>}</AutocompleteMenu.List>
 *       <AutocompleteMenu.Empty>No results</AutocompleteMenu.Empty>
 *     </AutocompleteMenu.Popup>
 *     <AutocompleteMenu.Preview />
 *   </AutocompleteMenu.Positioner>
 * </AutocompleteMenu.Root>
 * ```
 */
function Menu<C extends MenuCompletion = MenuCompletion>({ "aria-label": label, trigger, menu, className, children }: AutocompleteMenuProps<C>) {
  return (
    <Root trigger={trigger}>
      <Positioner>
        <Popup menu={menu} className={className}>
          <List<C> aria-label={label}>{(option) => <Item>{children ? children(option) : <MenuRow option={option} />}</Item>}</List>
        </Popup>
        <Preview />
      </Positioner>
    </Root>
  );
}

/** The completion list's menu, ready-made (`<AutocompleteMenu aria-label="Blocks" trigger="/" />`), and its parts. */
export const AutocompleteMenu = Object.assign(Menu, { Root, Positioner, Popup, List, Collection, Item, Empty, Pending, Footer, CloseItem, Preview });

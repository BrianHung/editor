"use client";

import type { CompletionOption, CompletionSection } from "@editor-components/autocomplete";
import { Autocomplete, type CompletionGroup, useCompletionPreview } from "@editor-components/autocomplete/react";
import { useIsomorphicLayoutEffect, useMergedRef, usePhrase } from "@editor-components/react";
import { type ComponentProps, createContext, Fragment, type ReactNode, useContext } from "react";
import { AutocompleteMenuRoot as Root, type AutocompleteMenuRootProps, useAutocompleteMenuState } from "@/components/ui/autocomplete-menu-state";
import { type MenuCompletion, MenuRow } from "@/components/ui/autocomplete-row";
import { menuEnter, menuItem, useScrollFade } from "@/components/ui/editor-menu";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { menuGap, type MenuPlacementProps, useMenuPlacement } from "@/components/ui/menu-placement";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The part of a menu that scrolls: its list. */
const scrollingList = (menu: HTMLElement) => menu.querySelector<HTMLElement>("[data-slot=autocomplete-list]");

/**
 * A section's heading: --editor-menu-group-label-padding (the first section's,
 * --editor-menu-first-group-label-padding), and, where --editor-menu-group-label-position is sticky,
 * held at the list's top over --editor-menu-group-label-background as the list scrolls.
 */
const groupLabel =
  "p-[var(--editor-menu-group-label-padding,var(--editor-menu-group-label-padding-top,6px)_var(--editor-menu-item-padding-x)_4px)] in-[[data-slot=autocomplete-group]:first-child]:p-[var(--editor-menu-first-group-label-padding,var(--editor-menu-group-label-padding,var(--editor-menu-group-label-padding-top,6px)_var(--editor-menu-item-padding-x)_4px))] [position:var(--editor-menu-group-label-position,static)] top-0 z-1 bg-[var(--editor-menu-group-label-background,transparent)] [font-weight:var(--editor-menu-group-label-weight)] text-(length:--editor-menu-group-label-size) text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))] leading-[var(--editor-menu-group-label-line-height,1.2)] [display:var(--editor-menu-group-label-display)]";

/** An item's index in the list, from the `List` that renders it. */
const ItemIndex = createContext<number | null>(null);
/** How many options a row of the list holds: more than one in a grid. */
const Columns = createContext(1);

/** Props for `AutocompleteMenu.Content`. */
export interface AutocompleteMenuContentProps
  extends MenuPlacementProps,
    Omit<EditorPopoverContentProps, keyof MenuPlacementProps | "align" | "collisionAvoidance" | "collisionPadding" | "container"> {}

/**
 * The menu in your `Popover`, open while the menu shows: under the query's chip, its left edge
 * on the chip's, or where its props (or a `MenuPlacement` around it) say. Focus stays in the text. A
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
    style: gap,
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
        className={cn("relative block font-editor", menuGap, menuEnter, className)}
        style={typeof style === "function" ? style : { ...gap, ...style }}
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
 * The menu's card, by the --editor-menu-* tokens: as tall as its rows up to --editor-menu-max-height,
 * its list scrolling with faded edges where a style fades them. Put it in `Content`, or in a
 * popover of your own. `data-slot="autocomplete-menu"`.
 */
function Popup({ menu, className, ref: forwarded, ...props }: AutocompleteMenuPopupProps) {
  const { setCard } = useAutocompleteMenuState("Popup");
  const fade = useScrollFade(scrollingList);
  const ref = useMergedRef(useMergedRef(setCard, fade), forwarded);
  return (
    <div
      data-slot="autocomplete-menu"
      data-menu={menu}
      ref={ref}
      className={cn(
        "relative flex max-h-[min(var(--available-height),var(--editor-menu-max-height,22rem))] w-[min(var(--editor-menu-width),var(--available-width))] flex-col overflow-hidden",
        "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background [font-weight:var(--editor-menu-font-weight)] text-editor-menu-foreground shadow-editor-menu",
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
 * The row the keys highlight is `data-focus-visible` (--editor-menu-highlight), the one the pointer
 * is on isn't (--editor-menu-hover), as in an `EditorMenu`.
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
          "min-h-0 flex-1 overflow-y-auto overscroll-contain py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) [scrollbar-width:thin] empty:p-0",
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
      {i > 0 && (
        <div
          aria-hidden
          data-slot="autocomplete-menu-separator"
          className="mx-[var(--editor-menu-separator-inset,calc(var(--editor-menu-padding-inline)*-1))] mt-(--editor-menu-separator-margin) mb-[var(--editor-menu-separator-margin-after,var(--editor-menu-separator-margin))] h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator [display:var(--editor-menu-separator-display)]"
        />
      )}
      <Autocomplete.Group
        className={columns > 1 ? "grid gap-(--editor-menu-item-spacing)" : "flex flex-col gap-(--editor-menu-item-spacing)"}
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

const status =
  "my-(--editor-menu-padding-block) mx-(--editor-menu-padding-inline) flex min-h-(--editor-menu-item-height) flex-none flex-col justify-center px-(--editor-menu-item-padding-x) text-(length:--editor-menu-font-size) text-editor-menu-muted empty:hidden";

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
      className={cn(
        "flex-none border-editor-menu-separator border-t-[length:var(--editor-menu-footer-border-width,1px)] py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) empty:hidden",
        bare && "border-t-0",
        className,
      )}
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
        <kbd aria-hidden className="ml-auto flex-none font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted">
          {hint}
        </kbd>
      )}
    </Autocomplete.CloseItem>
  );
}

/**
 * The highlighted option's `preview`, beside the card and centered on its row, where a style shows
 * previews (--editor-menu-preview-display). Put it beside `Popup`, in `Content`. It waits for the
 * first move through the rows, by the arrows or the pointer, as Notion's does: a menu just opened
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
        "absolute left-[calc(100%+var(--editor-menu-preview-gap,0.5rem))] w-[var(--editor-menu-preview-width,15rem)] -translate-y-1/2 rounded-[var(--editor-menu-preview-radius,var(--editor-menu-radius))] border-[length:var(--editor-menu-preview-border-width,var(--editor-menu-border-width))] border-editor-menu-border bg-[var(--editor-menu-preview-background,var(--editor-menu-background))] p-[var(--editor-menu-preview-padding,0.5rem)] text-[var(--editor-menu-preview-foreground,var(--editor-menu-foreground))] [box-shadow:var(--editor-menu-preview-shadow,var(--editor-menu-shadow))] [display:var(--editor-menu-preview-display,none)]",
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

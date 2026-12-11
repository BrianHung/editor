"use client";

import { Popover } from "@base-ui/react/popover";
import { autocompleteOf, type Completion, type CompletionSection, type Option } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { useEditorState, useEditorView, usePortalContainer, type VirtualAnchor } from "@editor-components/react";
import {
  type ComponentProps,
  createContext,
  Fragment,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { menuEnter, menuItem, tokenPx, useScrollFade } from "@/components/ui/editor-menu";
import { cn } from "@/lib/utils";

/** The part of a menu that scrolls: its list. */
const scrollingList = (menu: HTMLElement) => menu.querySelector<HTMLElement>("[data-slot=autocomplete-list]");

/**
 * Which side of the query menus open on. A page opens them below the line; a message box sits at
 * the bottom of its window, so `MessageComposer` opens them above. Either flips when there's no room.
 */
export const MenuSide = createContext<"top" | "bottom">("bottom");

/** The region menus stay inside, flipping and shrinking to fit it: a panel, a card. The viewport when unset. */
export const MenuBoundary = createContext<Element | null>(null);

/**
 * What menus open against, instead of the query's chip: the whole message box, or an element or
 * anchor of the app's. The offsets move the menu from its edge (negative overlaps it). With
 * `followChip`, only the side comes from it: along the line the menu stays at the chip.
 * `MessageComposer` sets it from its `menuAnchor`.
 */
export const MenuAnchor = createContext<{
  element: Element | VirtualAnchor | null;
  sideOffset?: number;
  alignOffset?: number;
  followChip?: boolean;
} | null>(null);

/**
 * A box menus open clear of: still at the query's chip along the line, but past the box's top or
 * bottom edge rather than over it. `MessageComposer` sets its box, so a menu above the text sits
 * above the whole box.
 */
export const MenuClearance = createContext<Element | null>(null);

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
  icon?: ReactNode;
  /**
   * Keys that do the same, shown at the row's end where a style shows them: one string as it is
   * typed (`#`, `1.`), or a list of keys, each in its own box (`["⌘", "⌥", "1"]`).
   */
  shortcut?: string | readonly string[];
  /** A word after the label in a pill: "New", "Beta". */
  badge?: string;
  /** Shown beside the menu while the row is highlighted, where a style shows previews. */
  preview?: ReactNode;
}

export interface AutocompleteMenuProps<C extends MenuCompletion> {
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  /**
   * The characters the list's query starts with (`/`, `@`, or several): this menu shows only those
   * lists, so one editor can have a menu per trigger. Without it, it shows whatever list is open.
   */
  trigger?: string | readonly string[];
  /** Overrides `MenuSide`. */
  side?: "top" | "bottom";
  /** What it opens against, when not the query's chip: the whole message box, say. `MenuAnchor` sets it too. */
  anchor?: Element | VirtualAnchor | null;
  /** The gap between the menu and what it opens against (negative overlaps it); `MenuAnchor`'s, or --editor-menu-trigger-gap, by default. */
  sideOffset?: number;
  /** A row's content, for completions of your own; by default its icon, label, detail and shortcut. */
  children?: (option: Option<C>) => ReactNode;
  /**
   * While a source is answering. Shown where nothing is yet, or, with `pendingSection`, at the end
   * of that section, under the last answer's rows: `<MenuSkeleton />`.
   */
  pending?: ReactNode;
  /** The section a slow source answers in, so its `pending` rows show there while it searches. */
  pendingSection?: CompletionSection;
  /** When nothing matches. Without it, the menu closes instead. */
  empty?: ReactNode;
  /** After the rows, inside the list's scroll: a hint such as "Type to search". */
  end?: ReactNode;
  /**
   * The row of the option that closes the list, where its source sets `closeOption`: below the
   * list, outside its scroll, and alone while nothing matches. "Close menu", and `esc` at its end.
   */
  closeOption?: { label: ReactNode; hint?: ReactNode };
  /** Below the list, outside its scroll, given the function that closes the list. */
  footer?: ReactNode | ((close: () => void) => ReactNode);
  /** Names the menu for a style, as `data-menu`: `"blocks"`, `"people"`. */
  menu?: string;
  className?: string;
  /** Classes for each row, after the menu's own. */
  itemClassName?: string;
}

/** A row's shortcut: one string as typed, or each key in its own `<kbd>`, which a style can box. Hidden from the option's name, which is its label. */
function Shortcut({ keys }: { keys: string | readonly string[] }) {
  return (
    <kbd
      aria-hidden
      data-slot="shortcut"
      className="ml-auto flex flex-none gap-(--editor-menu-shortcut-gap) [font-weight:var(--editor-menu-shortcut-weight)] font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted [display:var(--editor-menu-shortcut-display)]"
    >
      {typeof keys === "string"
        ? keys
        : keys.map((key, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
            <kbd key={i}>{key}</kbd>
          ))}
    </kbd>
  );
}

/** A completion's label with the part the query matched in `<mark>`s, colored by --editor-menu-match-*. */
export function MenuLabel({ className, ...props }: ComponentProps<typeof Autocomplete.Label>) {
  return (
    <Autocomplete.Label
      {...props}
      className={cn(
        "[&_mark]:bg-(--editor-menu-match-background) [&_mark]:font-(--editor-menu-match-weight) [&_mark]:text-(--editor-menu-match-color)",
        className,
      )}
    />
  );
}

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
export function MenuRow({ option }: { option: Option<MenuCompletion> }) {
  const { icon, detail, shortcut, badge } = option.completion;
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
export function MenuSkeleton({ rows = [0.55, 0.9, 0.7] }: { rows?: readonly number[] }) {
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

const groupLabel =
  "p-[var(--editor-menu-group-label-padding,var(--editor-menu-group-label-padding-top,6px)_var(--editor-menu-item-padding-x)_4px)] [font-weight:var(--editor-menu-group-label-weight)] text-(length:--editor-menu-group-label-size) text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))] leading-[var(--editor-menu-group-label-line-height,1.2)] [display:var(--editor-menu-group-label-display)]";

/**
 * The open completion list in a Base UI popover under the query's chip, its left edge on the
 * chip's (or against `MenuAnchor`'s element, the whole message box, where one is given): sections
 * under their headings with a line between them, the highlighted row's preview beside it,
 * placeholder rows while a slow source searches, and an optional footer. Focus stays in the text.
 * Styled by the --editor-menu-* tokens. The row the keys highlight is `data-focus-visible`
 * (--editor-menu-highlight), the one the pointer is on isn't (--editor-menu-hover), as in an `EditorMenu`.
 */
export function AutocompleteMenu<C extends MenuCompletion = MenuCompletion>({
  "aria-label": label,
  trigger,
  side,
  anchor,
  sideOffset,
  children,
  pending,
  pendingSection,
  empty,
  end,
  closeOption,
  footer,
  menu,
  className,
  itemClassName,
}: AutocompleteMenuProps<C>) {
  const list = useAutocomplete<C>();
  const view = useEditorView();
  const container = usePortalContainer();
  const preferred = useContext(MenuSide);
  const boundary = useContext(MenuBoundary);
  const at = useContext(MenuAnchor);
  const clearance = useContext(MenuClearance);
  const clear = useMemo(() => (clearance && list.anchor ? clearOf(list.anchor, clearance) : null), [clearance, list.anchor]);
  const along = useMemo(() => (at?.followChip && at.element && list.anchor ? clearOf(list.anchor, at.element) : null), [at, list.anchor]);
  // The pointer moving in the list highlights rows its way; a key in the text hands them back to the keys.
  const [pointer, setPointer] = useState(false);
  const dom = view?.dom;
  useEffect(() => {
    if (!dom) return;
    const keys = () => setPointer(false);
    dom.addEventListener("keydown", keys);
    return () => dom.removeEventListener("keydown", keys);
  }, [dom]);
  useEffect(() => {
    if (!list.open) setPointer(false);
  }, [list.open]);
  // Which trigger the open list's range starts with.
  const mine = useEditorState((state) => {
    if (!trigger) return true;
    const from = autocompleteOf(state)?.from;
    if (from == null) return false;
    const text = state.doc.textBetween(from, Math.min(from + 4, state.doc.content.size));
    return (typeof trigger === "string" ? [trigger] : trigger).some((t) => text.startsWith(t));
  });
  const inSection = !!(pendingSection && list.pending && pending);
  const closeRow = !!closeOption && list.closeOption;
  // Nothing to list: with a close row, that row is all that shows.
  const bare = !list.options.length && !(list.pending ? pending : empty);
  const nothing = bare && !closeRow;
  const shown = list.open && mine && !nothing;
  const preview = shown ? list.highlightedOption?.completion.preview : undefined;
  const card = useRef<HTMLDivElement>(null);
  const fade = useScrollFade(scrollingList);
  const cardRef = useCallback(
    (node: HTMLDivElement | null) => {
      card.current = node;
      fade(node);
    },
    [fade],
  );
  // The highlighted row's middle, from the card's top, for the preview to center on.
  const [middle, setMiddle] = useState<number | null>(null);
  const highlighted = list.highlighted;
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the highlight moves.
  useLayoutEffect(() => {
    if (!preview) return;
    let frame = 0;
    const place = () => {
      const row = card.current?.querySelector<HTMLElement>("[data-slot=autocomplete-item][data-highlighted]");
      const box = card.current?.getBoundingClientRect();
      // The popup mounts a frame after the list opens: look again then.
      if (!row || !box) {
        frame = requestAnimationFrame(place);
        return;
      }
      const r = row.getBoundingClientRect();
      setMiddle(r.top + r.height / 2 - box.top);
    };
    place();
    const el = card.current?.querySelector("[data-slot=autocomplete-list]");
    el?.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      el?.removeEventListener("scroll", place);
    };
  }, [preview, highlighted]);

  // A submenu shows in the list's place: on the side the list took, flipped or not, rather than
  // flipping back to the preferred side because it is shorter.
  const positioner = useRef<HTMLDivElement>(null);
  const inSubmenu = !!list.parent;
  const [kept, setKept] = useState<"top" | "bottom" | null>(null);
  // As the submenu commits, before the positioner places it again: where the list was placed.
  useLayoutEffect(() => {
    const placed = positioner.current?.getAttribute("data-side");
    setKept(inSubmenu && (placed === "top" || placed === "bottom") ? placed : null);
  }, [inSubmenu]);

  const groups = list.groups.map((group) => ({ section: group.section, options: group.options, pending: false }));
  if (inSection) {
    const found = groups.findIndex((g) => g.section?.name === pendingSection.name);
    const group = groups[found];
    if (group) groups[found] = { ...group, pending: true };
    else {
      const rank = pendingSection.rank ?? 1e9;
      const before = groups.findIndex((g) => (g.section?.rank ?? 1e9) > rank);
      groups.splice(before < 0 ? groups.length : before, 0, { section: pendingSection, options: [], pending: true });
    }
  }

  return (
    <Popover.Root open={shown} onOpenChange={(next) => !next && list.close()}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          ref={positioner}
          anchor={anchor ?? along ?? at?.element ?? clear ?? list.anchor}
          side={(inSubmenu && kept) || (side ?? preferred)}
          align="start"
          sideOffset={sideOffset ?? at?.sideOffset ?? (() => tokenPx(view?.dom, "--editor-menu-trigger-gap", 4))}
          alignOffset={at?.alignOffset ?? (() => tokenPx(view?.dom, "--editor-menu-trigger-shift", 0))}
          collisionPadding={8}
          collisionBoundary={boundary ?? "clipping-ancestors"}
          collisionAvoidance={{ side: inSubmenu && kept ? "none" : "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup
            {...list.popupProps}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            className={cn("relative font-editor outline-none", menuEnter)}
          >
            <Autocomplete.Root value={list}>
              <div
                ref={cardRef}
                data-menu={menu}
                className={cn(
                  "relative flex max-h-[min(var(--available-height),var(--editor-menu-max-height,22rem))] w-[min(var(--editor-menu-width),var(--available-width))] flex-col overflow-hidden",
                  "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background [font-weight:var(--editor-menu-font-weight)] text-editor-menu-foreground shadow-editor-menu",
                  className,
                )}
              >
                <Autocomplete.List
                  aria-label={label}
                  onMouseMove={(e) => (e.movementX || e.movementY) && setPointer(true)}
                  className={cn(
                    "min-h-0 flex-1 overflow-y-auto overscroll-contain py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) [scrollbar-width:thin]",
                    (bare || (!groups.length && !end)) && "p-0",
                  )}
                >
                  {groups.map((group, i) => (
                    <Fragment key={group.section?.name ?? ""}>
                      {i > 0 && (
                        <div
                          aria-hidden
                          data-slot="menu-separator"
                          className="mx-[var(--editor-menu-separator-inset,calc(var(--editor-menu-padding-inline)*-1))] mt-(--editor-menu-separator-margin) mb-[var(--editor-menu-separator-margin-after,var(--editor-menu-separator-margin))] h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator [display:var(--editor-menu-separator-display)]"
                        />
                      )}
                      <Autocomplete.Group
                        label={group.section?.name}
                        className="flex flex-col gap-(--editor-menu-item-spacing)"
                        labelProps={{ className: groupLabel }}
                      >
                        {group.options.map(({ option, index }) => (
                          <Autocomplete.Item
                            key={`${option.source}-${option.section?.name ?? ""}-${option.completion.label}-${option.completion.detail ?? ""}`}
                            index={index}
                            data-focus-visible={(!pointer && index === list.highlighted) || undefined}
                            className={cn(menuItem, itemClassName)}
                          >
                            {children ? children(option) : <MenuRow option={option} />}
                          </Autocomplete.Item>
                        ))}
                        {group.pending && pending}
                      </Autocomplete.Group>
                    </Fragment>
                  ))}
                  {end}
                </Autocomplete.List>
                {/* Beside the listbox, which holds only options: in the list's padding while the list is empty. */}
                <Autocomplete.Status
                  pending={inSection ? undefined : pending}
                  empty={empty}
                  className="my-(--editor-menu-padding-block) mx-(--editor-menu-padding-inline) flex min-h-(--editor-menu-item-height) flex-none flex-col justify-center px-(--editor-menu-item-padding-x) text-(length:--editor-menu-font-size) text-editor-menu-muted empty:hidden"
                />
                {(footer || closeRow) && (
                  <div
                    className={cn(
                      "flex-none border-editor-menu-separator border-t-[length:var(--editor-menu-footer-border-width,1px)] py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline)",
                      bare && "border-t-0",
                    )}
                  >
                    {closeRow && (
                      <Autocomplete.CloseItem
                        data-focus-visible={(!pointer && list.highlighted === list.options.length) || undefined}
                        onMouseMove={(e) => (e.movementX || e.movementY) && setPointer(true)}
                        className={cn(menuItem, itemClassName)}
                      >
                        <span className="flex-1 truncate">{closeOption.label}</span>
                        {closeOption.hint && (
                          <kbd aria-hidden className="ml-auto flex-none font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted">
                            {closeOption.hint}
                          </kbd>
                        )}
                      </Autocomplete.CloseItem>
                    )}
                    {typeof footer === "function" ? footer(list.close) : footer}
                  </div>
                )}
              </div>
              {preview && middle !== null && (
                <div
                  aria-hidden
                  data-slot="menu-preview"
                  className="absolute left-[calc(100%+var(--editor-menu-preview-gap,0.5rem))] w-[var(--editor-menu-preview-width,15rem)] -translate-y-1/2 rounded-[var(--editor-menu-preview-radius,var(--editor-menu-radius))] border-[length:var(--editor-menu-preview-border-width,var(--editor-menu-border-width))] border-editor-menu-border bg-[var(--editor-menu-preview-background,var(--editor-menu-background))] p-[var(--editor-menu-preview-padding,0.5rem)] text-[var(--editor-menu-preview-foreground,var(--editor-menu-foreground))] [box-shadow:var(--editor-menu-preview-shadow,var(--editor-menu-shadow))] [display:var(--editor-menu-preview-display,none)]"
                  style={{ top: middle }}
                >
                  {preview}
                </div>
              )}
            </Autocomplete.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

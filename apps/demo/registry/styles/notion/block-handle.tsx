// notion's copy of registry/block-handle.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import type { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { blockHandleOf, blockHandle } from "@editor-components/block-handle";
import { contentAttributes, transactionListener } from "@editor-components/core";
import { blockActions } from "@editor-components/extensions/block-actions";
import { BlockHandle as Headless, type UseBlockHandle, useBlockHandle } from "@editor-components/block-handle/react";
import { useEditorState, useExtension, usePhrase } from "@editor-components/react";
import { useTextDirection } from "@editor-components/react/utils";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  useLayoutEffect,
} from "react";
import { BlockMenuItems, BlockMenuContent, type BlockMenuItemsProps } from "@/registry/styles/notion/block-menu";
import {
  BlockMenuFilter,
  type BlockMenuKeysOptions,
  BlockMenuProvider,
  useBlockMenuKeys,
  useBlockMenuState,
  useMoveTo,
} from "@/registry/styles/notion/block-menu-sections";
import { EditorMenu, type EditorMenuContentProps, EditorMenuTrigger } from "@/registry/styles/notion/editor-menu";
import { EditorPositioner, useFinalFocus } from "@/components/ui/editor-popover";
import { EditorTooltip } from "@/registry/styles/notion/editor-tooltip";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** Blocks dropped where the drag left them fade in over 200ms, still selected, unless motion is reduced. */
const fadeInDropped = transactionListener.of(({ view, transactions, state }) => {
  if (!transactions.some((tr) => tr.getMeta("uiEvent") === "drop" && tr.docChanged)) return;
  if (view.dom.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const range = blockActions.rangeOf(state, state.selection);
  if (!range) return;
  for (let i = range.startIndex, pos = range.from; i < range.endIndex; i++) {
    const dom = view.nodeDOM(pos);
    if (dom instanceof HTMLElement) dom.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" });
    pos += range.parent.child(i).nodeSize;
  }
});

// While a block is dragged the text says so (`data-dragging`), so the drop line between blocks is the
// only line drawn, not text's drop cursor before it.
const extension = [blockHandle(), contentAttributes.of((state) => (blockHandleOf(state)?.dragging ? { "data-dragging": "" } : null)), fadeInDropped];

// Shown by a finger, above the line, each button takes a tap 44 px square: up from the line and out
// from the pair, never over the text below.
const handleButton = cn(
  "relative flex h-6 items-center justify-center outline-none transition-[background] duration-[20ms] ease-in focus-visible:editor-focus-ring hover:bg-muted data-popup-open:bg-muted text-foreground/43 rounded-[4px] cn-block-handle",
  "in-data-touch:after:absolute in-data-touch:after:inset-x-0 in-data-touch:after:-top-5 in-data-touch:after:bottom-0 in-data-touch:after:content-['']",
  "in-data-touch:first:after:-start-6 in-data-touch:last:after:-end-6",
);

const HandleContext = createContext<UseBlockHandle | null>(null);

function useHandle(part: string): UseBlockHandle {
  const value = useContext(HandleContext);
  if (!value) throw new Error(`<BlockHandle.${part}> must be inside <BlockHandle.Root>.`);
  return value;
}

/**
 * The handle's state, for the parts inside: the block under the pointer, its drag and its menu
 * (`useBlockHandle`). Adds `blockHandle` while mounted, and renders its parts once it is in.
 */
function Root({
  children,
}: {
  /** The handle's parts: `Positioner` and what goes in it. */
  children?: ReactNode | undefined;
}) {
  useExtension(extension);
  const ready = useEditorState((state) => blockHandleOf(state) !== null);
  return ready ? <Ready>{children}</Ready> : null;
}

function Ready({ children }: { children?: ReactNode | undefined }) {
  const handle = useBlockHandle();
  return (
    <HandleContext.Provider value={handle}>
      <Headless.Root value={handle}>{children}</Headless.Root>
    </HandleContext.Provider>
  );
}

/**
 * The handle in a Base UI popover at the start of the block under the pointer (its left, or its
 * right in right-to-left text), centred on its first line, never flipped to the other side; shown
 * by a finger, above the line at its end. A style can fade it in and out (it shows
 * at once by default); moving to another block it then fades out where it was as it fades in at the
 * new one. The gap to the text is its own padding, so the pointer crossing
 * it stays on the handle. On a phone, or a window too narrow for the margin, a tap on a block shows
 * its handle over the end of its first line instead (`data-compact`), so its menu is a tap away.
 * `data-slot="block-handle"`.
 *
 * It is `EditorPositioner` with a popup of its own rather than `EditorPopoverContent`: the handle is
 * not a popup but part of the page's margin, so its layer is under every menu and popover (`z-30`).
 */
function Positioner({ className, children, ...props }: ComponentProps<typeof Popover.Popup>) {
  const finalFocus = useFinalFocus();
  const handle = useHandle("Positioner");
  const popup = useRef<HTMLDivElement>(null);
  useHandleMove(handle, popup);
  const dir = useTextDirection();
  const compact = useCompact();
  // With no margin to sit in, the handle goes over the end of the block's first line; shown by a
  // finger, above the line, so it doesn't cover the last word under it.
  const start = dir === "rtl" ? "right" : "left";
  const above = handle.touch;
  return (
    <Popover.Root open={handle.open}>
      <EditorPositioner
        parts={Popover}
        anchor={handle.anchor}
        dir={dir}
        side={above ? "top" : compact ? (start === "left" ? "right" : "left") : start}
        align={above ? "end" : "center"}
        sideOffset={above ? 4 : compact ? ({ positioner }) => -positioner.width : 0}
        collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
        className="z-30"
      >
        <Popover.Popup
          {...handle.popupProps}
          data-slot="block-handle"
          {...props}
          ref={popup}
          initialFocus={false}
          finalFocus={finalFocus}
          role="presentation"
          data-compact={compact || undefined}
          className={cn(
            "flex items-center font-sans outline-none data-compact:rounded-md data-compact:bg-background data-compact:ps-1 data-compact:shadow-sm pe-4",
            "[transition-property:opacity] data-ending-style:opacity-0 data-starting-style:opacity-0 data-leaving:pointer-events-none data-leaving:opacity-0 data-arriving:opacity-0 data-arriving:transition-none motion-reduce:transition-none duration-200 ease-[cubic-bezier(0,0,.58,1)]",
            className,
          )}
        >
          {children}
        </Popover.Popup>
      </EditorPositioner>
    </Popover.Root>
  );
}

/** A window too narrow for the margin, or a finger: where the handle can't sit beside the text. */
const COMPACT = "(max-width: 479px), (pointer: coarse)";

const watchCompact = (change: () => void) => {
  const query = matchMedia(COMPACT);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

/** Whether the handle has no margin to sit in (`COMPACT`); never on a server. */
const useCompact = () =>
  useSyncExternalStore(
    watchCompact,
    () => matchMedia(COMPACT).matches,
    () => false,
  );

/** The longest of an element's transitions, in ms: 0 when the style doesn't fade it. */
function fadeOf(el: HTMLElement): number {
  const style = getComputedStyle(el);
  const ms = (list: string) => list.split(",").map((t) => Number.parseFloat(t) * (t.trim().endsWith("ms") ? 1 : 1000) || 0);
  const delays = ms(style.transitionDelay);
  return Math.max(0, ...ms(style.transitionDuration).map((d, i) => d + (delays[i] ?? 0)));
}

/**
 * When the pointer moves to another block while the handle shows, and the style fades it, a copy of
 * it fades out where it was while the handle fades in beside the new block, so the two cross rather
 * than leave a gap. Run before the positioner is placed again, while it is still where it was.
 */
function useHandleMove(handle: UseBlockHandle, popup: RefObject<HTMLDivElement | null>) {
  const { block, open, menuOpen } = handle;
  const from = block?.from ?? null;
  const shownFrom = useRef(from);
  const copies = useRef(new Set<HTMLElement>());
  useLayoutEffect(() => {
    const el = popup.current;
    const moved = shownFrom.current !== null && from !== null && shownFrom.current !== from;
    shownFrom.current = from;
    const positioner = el?.parentElement;
    if (!el || !positioner || !moved || !open || menuOpen) return;
    const fade = fadeOf(el);
    if (!fade) return;
    const copy = positioner.cloneNode(true);
    if (!(copy instanceof HTMLElement)) return;
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    for (const named of copy.querySelectorAll("[id]")) named.removeAttribute("id");
    positioner.after(copy);
    copies.current.add(copy);
    const leaving = copy.querySelector("[data-slot=block-handle]");
    leaving?.getBoundingClientRect();
    leaving?.setAttribute("data-leaving", "");
    const timer = setTimeout(() => {
      copy.remove();
      copies.current.delete(copy);
    }, fade + 50);
    // The handle starts clear at the new block, and fades in from there two frames on.
    el.setAttribute("data-arriving", "");
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => el.removeAttribute("data-arriving"));
    });
    return () => {
      cancelAnimationFrame(frame);
      el.removeAttribute("data-arriving");
      // A move cut short by the next keeps its copy fading; the handle going takes them all.
      if (!popup.current) clearTimeout(timer);
    };
  }, [from, open, menuOpen, popup]);
  useEffect(() => {
    const all = copies.current;
    return () => {
      for (const copy of all) copy.remove();
      all.clear();
    };
  }, []);
}

/** + with its tooltip: adds a block below (⌥ above), and with `slash` types `/` in it, to open a slash menu. */
function Add({
  slash = true,
  className,
  ...props
}: Omit<ComponentProps<typeof Headless.Add>, "insertText"> & {
  /** Whether the new block starts with `/`, opening a slash menu. Default true. */
  slash?: boolean | undefined;
}) {
  const say = usePhrase();
  return (
    <EditorTooltip
      label={
        <>
          <b>{say("Click")}</b> {say("to add below")}
          {"\n"}
          <b>{say("Option-click")}</b> {say("to add above")}
        </>
      }
    >
      <Headless.Add data-slot="block-handle-add" insertText={slash ? "/" : undefined} className={cn(handleButton, "w-6", className)} {...props}>
        <EditorIcons.plus aria-hidden className="size-4 flex-none w-[15.25px] h-[15.25px] cn-block-handle-add-icon" />
      </Headless.Add>
    </EditorTooltip>
  );
}

/**
 * The block's menu, open while the handle's is: put `Drag` in it, its trigger, and `MenuContent`.
 * A press on the handle opens nothing (it may start a drag); the click that ends it does, and
 * selects the block, as a drag does. ⌘/ opens it from the text for the block with the cursor, and
 * Escape then puts focus back there.
 */
function HandleMenu({
  children,
  search = true,
  ...props
}: Omit<ComponentProps<typeof EditorMenu>, "open" | "onOpenChange" | "children"> & {
  /** The menu's trigger and content: `Drag` and `MenuContent`. */
  children?: ReactNode | undefined;
  /** Whether the content has a search field that filters it, as `BlockMenuItems` has. Default true. */
  search?: boolean | undefined;
}) {
  const handle = useHandle("Menu");
  const { filter, state } = useBlockMenuState({ block: handle.block, open: handle.menuOpen, submenuProps: handle.partProps });
  return (
    <BlockMenuFilter search={search} {...filter.provider}>
      <MenuParts.Provider value={filter}>
        <EditorMenu
          {...props}
          {...filter.root}
          open={handle.menuOpen}
          onOpenChange={(open: boolean, details: Menu.Root.ChangeEventDetails) => {
            // The handle is also what drags, so a press opens nothing: the click that ends it does.
            if (open && details.event.type === "mousedown") return;
            // From the handle the block is selected as the menu opens, as a drag selects it.
            if (!(open && handle.openedFromKeyboard)) handle.setMenuOpen(open, details);
          }}
        >
          <BlockMenuProvider value={state}>{children}</BlockMenuProvider>
        </EditorMenu>
      </MenuParts.Provider>
    </BlockMenuFilter>
  );
}

const MenuParts = createContext<ReturnType<typeof useBlockMenuState>["filter"] | null>(null);

/** ⋮⋮ with its tooltip: drags the block, and is the trigger of `Menu`. */
function Drag({ className, ...props }: Omit<ComponentProps<typeof Headless.Drag>, "render">) {
  const say = usePhrase();
  return (
    <EditorTooltip
      label={
        <>
          <b>{say("Drag")}</b> {say("to move")}
          {"\n"}
          <b>{say("Click")}</b> {say("or ⌘/ to open menu")}
        </>
      }
    >
      <Headless.Drag
        data-slot="block-handle-drag"
        render={<EditorMenuTrigger className={cn(handleButton, "cursor-grab w-4.5 cn-block-handle-editor-menu-trigger", className)} />}
        {...props}
      >
        <EditorIcons.gripVertical aria-hidden className="size-4 flex-none w-6 h-6 cn-block-handle-drag-icon" />
      </Headless.Drag>
    </EditorTooltip>
  );
}

/**
 * The menu's popup, at the handle's start side, filtered by its search field: put `BlockMenuItems` in it, or
 * items of your own (`EditorMenuItem`s; `useBlockMenu().block` is the block). Moving the pointer
 * onto it, or a submenu, keeps the handle.
 */
function MenuContent({ className, ...props }: EditorMenuContentProps) {
  const handle = useHandle("MenuContent");
  const parts = useContext(MenuParts);
  const rtl = useTextDirection() === "rtl";
  if (!parts) throw new Error("<BlockHandle.MenuContent> must be inside <BlockHandle.Menu>.");
  return (
    <BlockMenuContent
      data-slot="block-handle-menu-content"
      {...handle.partProps}
      side={rtl ? "right" : "left"}
      align="center"
      data-instant={handle.openedFromKeyboard ? "" : undefined}
      className={className}
      {...props}
      filter={parts}
    />
  );
}

/** Props for `BlockHandle`: `BlockMenuItems`' for its menu, and the rest for the handle's popup (`Positioner`). */
export type BlockHandleProps = Omit<ComponentProps<typeof Popover.Popup>, "children"> &
  Pick<BlockMenuItemsProps, "lastEdited" | "palette" | "moveRows" | "moveTo" | "children" | keyof BlockMenuKeysOptions> & {
    /** Whether + types `/` in the new block, to open a slash menu. Default true. */
    slash?: boolean | undefined;
  };

/** The block menu's keys (`useBlockMenuKeys`), bound while the handle is, and Move to's `onMove` (`useMoveTo`). */
function Keys({ moveTo, ...options }: BlockMenuKeysOptions & Pick<BlockHandleProps, "moveTo">) {
  useBlockMenuKeys(options);
  useMoveTo(moveTo);
  return null;
}

/**
 * The handle beside the block under the pointer, its parts arranged as most pages have them: + adds
 * a block below (⌥ above), another item beside a list item, and ⋮⋮ drags the block or, clicked,
 * opens its menu, `BlockMenuItems` with the props given and `children` as more actions. ⌘/ opens the same
 * menu from the text for the block with the cursor, and its keys (⌘D, ⌘⇧↑, ⌘⇧↓, ⌘⌃L) work without
 * it. For a menu of your own, arrange the parts:
 *
 * ```tsx
 * <BlockHandle.Root>
 *   <BlockHandle.Positioner>
 *     <BlockHandle.Add />
 *     <BlockHandle.Menu>
 *       <BlockHandle.Drag />
 *       <BlockHandle.MenuContent>{yourItems}</BlockHandle.MenuContent>
 *     </BlockHandle.Menu>
 *   </BlockHandle.Positioner>
 * </BlockHandle.Root>
 * ```
 */
function Handle({ className, slash, linkTo, onComment, suggestEdits, lastEdited, palette, moveRows, moveTo, children, ...props }: BlockHandleProps) {
  return (
    <Root>
      <Keys linkTo={linkTo} onComment={onComment} suggestEdits={suggestEdits} moveTo={moveTo} />
      <Positioner className={className} {...props}>
        <Add slash={slash} />
        <HandleMenu>
          <Drag />
          <MenuContent>
            <BlockMenuItems
              linkTo={linkTo}
              onComment={onComment}
              suggestEdits={suggestEdits}
              lastEdited={lastEdited}
              palette={palette}
              moveRows={moveRows}
              moveTo={moveTo}
            >
              {children}
            </BlockMenuItems>
          </MenuContent>
        </HandleMenu>
      </Positioner>
    </Root>
  );
}

/** The block handle, ready-made (`<BlockHandle />`), and its parts. */
export const BlockHandle = Object.assign(Handle, { Root, Positioner, Add, Menu: HandleMenu, Drag, MenuContent });

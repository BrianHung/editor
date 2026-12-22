"use client";

import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { blockHandleOf, blockHandle } from "@editor-components/block-handle";
import { BlockHandle as Headless, type UseBlockHandle, useBlockHandle } from "@editor-components/block-handle/react";
import { useEditorState, useExtension, usePortalContainer, useTextDirection, usePhrase } from "@editor-components/react";
import { type ComponentProps, createContext, type ReactNode, type RefObject, useContext, useEffect, useRef, useState } from "react";
import { BlockMenuItems, BlockMenuContent, type BlockMenuItemsProps } from "@/components/ui/block-menu";
import { type BlockMenuKeysOptions, BlockMenuProvider, useBlockMenuKeys, useBlockMenuState } from "@/components/ui/block-menu-state";
import { useMoveTo } from "@/components/ui/block-menu-sections";
import { EditorMenu, type EditorMenuContentProps, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

const extension = blockHandle();

const handleButton =
  "flex h-[var(--editor-handle-height,1.5rem)] items-center justify-center rounded-[var(--editor-handle-radius,var(--editor-toolbar-button-radius))] text-[var(--editor-handle-foreground,var(--editor-muted))] outline-none transition-[background] duration-[20ms] ease-in hover:bg-editor-toolbar-hover focus-visible:editor-focus-ring data-popup-open:bg-editor-toolbar-hover";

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
 * right in right-to-left text), centred on its first line, never flipped to the other side. It fades in and out by --editor-handle-duration and -easing (at
 * once by default); moving to another block it fades out where it was, then shows at the new block
 * at once. The gap to the text (--editor-handle-offset) is its own padding, so the pointer crossing
 * it stays on the handle. `data-slot="block-handle"`.
 *
 * It is Base UI's positioner rather than `EditorPopoverContent`: the handle is not a popup but part
 * of the page's margin, so its layer is under every menu and popover (`z-30`), which only the
 * positioner sets.
 */
function Positioner({ className, children, ...props }: ComponentProps<typeof Popover.Popup>) {
  const handle = useHandle("Positioner");
  const popup = useRef<HTMLDivElement>(null);
  const moving = useHandleMove(handle, popup);
  const container = usePortalContainer();
  const dir = useTextDirection();
  return (
    <Popover.Root open={handle.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={moving.anchor}
          dir={dir}
          side={dir === "rtl" ? "right" : "left"}
          align="center"
          collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
          className="z-30"
        >
          <Popover.Popup
            {...handle.popupProps}
            data-slot="block-handle"
            {...props}
            ref={popup}
            data-leaving={moving.leaving || undefined}
            data-arrived={moving.arrived || undefined}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            className={cn(
              // Not on a phone, as Notion's isn't: a window too narrow for the margin, or a finger, which hovers nothing.
              "flex items-center pe-[var(--editor-handle-offset,4px)] font-editor outline-none max-[479px]:hidden pointer-coarse:hidden",
              "transition-opacity duration-(--editor-handle-duration) ease-(--editor-handle-easing) data-ending-style:opacity-0 data-starting-style:opacity-0 data-leaving:pointer-events-none data-leaving:opacity-0 data-arrived:transition-none motion-reduce:transition-none",
              className,
            )}
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Where the handle shows. When the pointer moves to another block while it shows, and the style
 * fades it (--editor-handle-duration), it fades out where it was (`leaving`) and then shows beside the
 * new block at once (`arrived`, for a frame), so it doesn't slide or blink between blocks.
 */
function useHandleMove(handle: UseBlockHandle, popup: RefObject<HTMLDivElement | null>) {
  const { anchor, block, open, menuOpen } = handle;
  const [shown, setShown] = useState(anchor);
  const [leaving, setLeaving] = useState(false);
  const [arrived, setArrived] = useState(false);
  const from = block?.from ?? null;
  const shownFrom = useRef(from);
  useEffect(() => {
    const el = popup.current;
    const moved = shownFrom.current !== null && from !== null && shownFrom.current !== from;
    const settle = () => {
      shownFrom.current = from;
      setShown(anchor);
      setLeaving(false);
    };
    if (!el || !moved || !open || menuOpen) return settle();
    // Leaving, the handle runs the style's fade out, if it has one: the browser says whether it does.
    el.setAttribute("data-leaving", "");
    const fades = el.getAnimations?.() ?? [];
    if (!fades.length) {
      el.removeAttribute("data-leaving");
      return settle();
    }
    setLeaving(true);
    let current = true;
    Promise.allSettled(fades.map((fade) => fade.finished)).then(() => {
      if (!current) return;
      settle();
      setArrived(true);
    });
    return () => {
      current = false;
    };
  }, [anchor, from, open, menuOpen, popup]);
  useEffect(() => {
    if (!arrived) return;
    // Two frames: the new place is painted at full opacity before the fade comes back.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setArrived(false));
    });
    return () => cancelAnimationFrame(frame);
  }, [arrived]);
  return { anchor: shown, leaving, arrived };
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
      <Headless.Add
        data-slot="block-handle-add"
        insertText={slash ? "/" : undefined}
        className={cn(handleButton, "w-[var(--editor-handle-add-width,1.25rem)]", className)}
        {...props}
      >
        <EditorIcons.plus aria-hidden className="size-[var(--editor-handle-add-icon-size,var(--editor-handle-icon-size,var(--editor-icon-size)))] flex-none" />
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
  ...props
}: Omit<ComponentProps<typeof EditorMenu>, "open" | "onOpenChange" | "children"> & {
  /** The menu's trigger and content: `Drag` and `MenuContent`. */
  children?: ReactNode | undefined;
}) {
  const handle = useHandle("Menu");
  const { focus, filter, state } = useBlockMenuState({ block: handle.block, open: handle.menuOpen, submenuProps: handle.partProps });
  return (
    <Menu.FilterProvider {...filter.provider}>
      <MenuParts.Provider value={{ focus, filter }}>
        <EditorMenu
          {...props}
          {...filter.root}
          open={handle.menuOpen}
          onOpenChange={(open: boolean, details: Menu.Root.ChangeEventDetails) => {
            // The handle is also what drags, so a press opens nothing: the click that ends it does.
            if (open && details.event.type === "mousedown") return;
            focus.onOpenChange(open, details);
            // From the handle the block is selected as the menu opens, as a drag selects it.
            if (!(open && handle.openedFromKeyboard)) handle.setMenuOpen(open);
          }}
        >
          <BlockMenuProvider value={state}>{children}</BlockMenuProvider>
        </EditorMenu>
      </MenuParts.Provider>
    </Menu.FilterProvider>
  );
}

const MenuParts = createContext<Pick<ReturnType<typeof useBlockMenuState>, "focus" | "filter"> | null>(null);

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
        render={<EditorMenuTrigger className={cn(handleButton, "w-[var(--editor-handle-drag-width,1.25rem)] cursor-grab", className)} />}
        {...props}
      >
        <EditorIcons.gripVertical
          aria-hidden
          className="size-[var(--editor-handle-drag-icon-size,var(--editor-handle-icon-size,var(--editor-icon-size)))] flex-none"
        />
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
      className={className}
      {...props}
      focus={parts.focus}
      filter={parts.filter}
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

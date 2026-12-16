"use client";

import { Menu } from "@base-ui/react/menu";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import type { Palette } from "@editor-components/extensions/color";
import { keepFocus, useEditorState } from "@editor-components/react";
import { forwardRef, type ReactNode, useState } from "react";
import {
  type BlockMenuKeysOptions,
  BlockMenuProvider,
  nodeRangeAt,
  useBlockInfo,
  useBlockKinds,
  useBlockMenu,
  useBlockMenuState,
} from "@/components/ui/block-menu-state";
import {
  BlockActionItems,
  BlockMenuFooter,
  blockMenuList,
  blockMenuSurface,
  CodeBlockItems,
  ColorSubmenu,
  type LastEdited,
  MenuSearch,
  type MoveToOptions,
  ReviewItems,
  TurnIntoSubmenu,
} from "@/components/ui/block-menu-sections";
import {
  EditorMenu,
  EditorMenuContent,
  type EditorMenuContentProps,
  EditorMenuSeparator,
  EditorMenuTrigger,
  type useMenuFilter,
  type useMenuFocus,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

export { type LastEdited, MenuSearch, type MoveDestination, type MoveToOptions, MoveToSubmenu, useMoveTo } from "@/components/ui/block-menu-sections";
export {
  type BlockMenuKeysOptions,
  BlockMenuProvider,
  type BlockMenuState,
  onBlock,
  useBlockMenu,
  useBlockMenuKeys,
  useBlockMenuState,
} from "@/components/ui/block-menu-state";

/** A menu's `finalFocus`: where its last action asked for focus, or else `fallback`. */
const focusAfterClose = (focusAfter: { current: (() => HTMLElement | null) | null }, fallback: () => HTMLElement | boolean) => (): HTMLElement | boolean => {
  const target = focusAfter.current?.();
  focusAfter.current = null;
  return target ?? fallback();
};

/**
 * A block's menu's popup, `aria-label="Block"` and `data-menu="block"`, as wide as
 * --editor-block-menu-width, filtered by its search field. Focus goes back to the text after an
 * action, or where the action asked. Inside `BlockHandle.Menu` or `BlockActionsButton`; give it
 * `filter.popup` and the menu's `focus` from `useBlockMenuState`.
 */
export const BlockMenuContent = forwardRef<
  HTMLDivElement,
  EditorMenuContentProps & { focus: ReturnType<typeof useMenuFocus>; filter: ReturnType<typeof useMenuFilter> }
>(function BlockMenuContent({ focus, filter, className, ...props }, ref) {
  const { focusAfter } = useBlockMenu();
  return (
    <EditorMenuContent
      ref={ref}
      aria-label="Block"
      data-menu="block"
      {...props}
      {...filter.popup}
      className={cn(blockMenuSurface, className)}
      finalFocus={focusAfterClose(focusAfter, focus.finalFocus)}
    />
  );
});

/** What a host adds to a block's menu. Every option is optional; an action without one is left out. */
export interface BlockMenuItemsProps extends BlockMenuKeysOptions {
  /** Who last edited the block, for the menu's footer. */
  lastEdited?: ((block: BlockRange) => LastEdited | null) | undefined;
  /** The colors Color offers. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Rows for Move up and Move down, which ⌘⇧↑ and ⌘⇧↓ do anyway. Default true. */
  moveRows?: boolean | undefined;
  /** Move to ▸, to the host's places: another page, a channel. Left out without. */
  moveTo?: MoveToOptions | undefined;
  /** More actions in their own group: "Ask AI". `EditorMenuItem`s; `useBlockMenu().block` is the block. */
  children?: ReactNode | undefined;
}

/**
 * A block's actions, in `BlockHandle.MenuContent` or `BlockActionsButton`: a search field, a section
 * for its kind (Turn into, Color; for code its caption, Copy code, Wrap code and Language), then Copy
 * link, Duplicate, Move, Move to, Delete, the host's Comment, Suggest edits and own actions (`children`), and a
 * footer with who last edited it and how long it is. While searching, the kinds Turn into offers and
 * the colors are rows of their own. Needs `defineBlockActions` and `defineColor`, as `defineBasicExtension` has;
 * Copy link needs `defineBlockIds`.
 */
export function BlockMenuItems(props: BlockMenuItemsProps) {
  const { block } = useBlockMenu();
  return block && <Items block={block} {...props} />;
}

function Items({
  block,
  children,
  lastEdited,
  onComment,
  suggestEdits,
  linkTo,
  palette,
  moveRows = true,
  moveTo,
}: BlockMenuItemsProps & { block: BlockRange }) {
  const { open, query } = useBlockMenu();
  const { kinds, current } = useBlockKinds(block, open);
  const info = useBlockInfo(block);
  const searching = query.trim() !== "";
  return (
    <>
      <MenuSearch placeholder="Search actions…" />
      <Menu.List aria-label="Block" className={blockMenuList}>
        {!searching && current.label && (
          <div data-slot="block-menu-label" className={sectionLabel}>
            {current.label}
          </div>
        )}
        {kinds.length > 0 && <TurnIntoSubmenu block={block} kinds={kinds} current={current} />}
        {info.code ? <CodeBlockItems block={block} info={info} /> : <ColorSubmenu block={block} current={current} palette={palette} />}
        {!searching && <EditorMenuSeparator />}
        <BlockActionItems block={block} linked={!!info.id} linkTo={linkTo} moveRows={moveRows} moveTo={moveTo} />
        {(onComment || suggestEdits) && !searching && <EditorMenuSeparator />}
        <ReviewItems block={block} onComment={onComment} suggestEdits={suggestEdits} />
        {children && !searching && <EditorMenuSeparator />}
        {children}
        {!searching && (
          <>
            <EditorMenuSeparator />
            <BlockMenuFooter edited={lastEdited?.(block) ?? null} words={info.words} characters={info.characters} />
          </>
        )}
      </Menu.List>
    </>
  );
}

const sectionLabel =
  "[padding:var(--editor-menu-group-label-padding,0.375rem_var(--editor-menu-item-padding-x)_0.25rem)] font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-(--editor-menu-group-label-color,var(--editor-menu-muted))";

/**
 * A ⋯ button that opens the menu of the block at `getPos()`: `children`, the same actions as the
 * handle's (`BlockMenuItems`) by default. For a block's own header: a code block's.
 */
export function BlockActionsButton({
  getPos,
  className,
  children = <BlockMenuItems />,
}: {
  /** The block's position, as a node view's `getPos` gives it. */
  getPos: () => number;
  /** Classes for the ⋯ button. */
  className?: string | undefined;
  /** The menu's items. Default `<BlockMenuItems />`. */
  children?: ReactNode | undefined;
}) {
  const [open, setOpen] = useState(false);
  const block = useEditorState(
    (state) => (open ? nodeRangeAt(state, getPos()) : null),
    (a, b) => a?.from === b?.from && a?.to === b?.to,
  );
  const { focus, filter, state } = useBlockMenuState({ block, open });
  return (
    <Menu.FilterProvider {...filter.provider}>
      <EditorMenu
        {...filter.root}
        open={open}
        onOpenChange={(next: boolean, details: Menu.Root.ChangeEventDetails) => {
          focus.onOpenChange(next, details);
          setOpen(next);
        }}
      >
        <EditorMenuTrigger aria-label="Block actions" className={className} onMouseDown={keepFocus()}>
          <EditorIcons.more aria-hidden className="size-4" />
        </EditorMenuTrigger>
        <BlockMenuProvider value={state}>
          <BlockMenuContent focus={focus} filter={filter} align="end">
            {children}
          </BlockMenuContent>
        </BlockMenuProvider>
      </EditorMenu>
    </Menu.FilterProvider>
  );
}

"use client";

import { Menu } from "@base-ui/react/menu";
import { addTransactionListener, effectValues } from "@editor-components/core";
import { type BlockRange, blocksMovedOut, moveBlocksOut } from "@editor-components/extensions/block-actions";
import { useEditorState, useEditorView, useLatest } from "@editor-components/react";
import type { Slice } from "prosemirror-model";
import { type ReactNode, useEffect } from "react";
import { onBlock, useBlockMenu } from "@/components/ui/block-menu-state";
import { EditorMenuContent, EditorMenuItem, EditorSubmenu, EditorSubmenuTrigger, useMenuFilter } from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";
import { blockMenuList, blockMenuSurface, MenuSearch, rowIcon, useRun } from "./block-menu-parts";

/** A place a block can be moved to, as the host lists them: another page, a channel. */
export interface MoveDestination {
  id: string;
  label: string;
  /** Beside the label: a page's emoji or icon. */
  icon?: ReactNode | undefined;
}

/** Where Move to takes a block, and how: the host's own places, as no editor knows its pages. */
export interface MoveToOptions {
  /** The places offered, in order; the search field filters them by label. */
  destinations: readonly MoveDestination[];
  /**
   * Take the blocks to `destination`: `content` is them, as a slice of this document. Called once
   * they have left it (`blocksMovedOut`), so a move the editor refused, as while suggesting, never is.
   */
  onMove: (destination: MoveDestination, content: Slice) => void;
}

/**
 * Hands the blocks Move to took out to `onMove`, as each move is applied. It listens for as long as
 * the editor is up, as the menu that started the move has closed by the time it lands.
 */
export function useMoveTo(moveTo: MoveToOptions | undefined) {
  const view = useEditorView();
  const latest = useLatest(moveTo);
  useEffect(
    () =>
      view
        ? addTransactionListener(view, ({ transactions }) => {
            for (const tr of transactions)
              for (const { to, content } of effectValues(tr, blocksMovedOut)) {
                const destination = latest.current?.destinations.find((d) => d.id === to);
                if (destination) latest.current?.onMove(destination, content);
              }
          })
        : undefined,
    [view],
  );
}

/**
 * Move to ▸: the host's destinations, filtered as you type, as Notion's page picker is; or while
 * searching the menu, rows of their own. Left out where the blocks can't move, as while suggesting.
 */
export function MoveToSubmenu({ block, destinations }: { block: BlockRange } & Pick<MoveToOptions, "destinations">) {
  const { query, submenuProps } = useBlockMenu();
  const filter = useMenuFilter();
  const run = useRun();
  const movable = useEditorState((state) => onBlock(block, moveBlocksOut(""))(state));
  if (!movable) return null;
  const rows = destinations.map((destination) => (
    <EditorMenuItem key={destination.id} icon={destination.icon} onClick={() => run(onBlock(block, moveBlocksOut(destination.id)))}>
      {query.trim() === "" ? destination.label : `Move to ${destination.label}`}
    </EditorMenuItem>
  ));
  if (query.trim() !== "") return rows;
  return (
    <Menu.FilterProvider {...filter.provider}>
      <EditorSubmenu {...filter.root}>
        <EditorSubmenuTrigger icon={<EditorIcons.moveTo className={rowIcon} />}>Move to</EditorSubmenuTrigger>
        <EditorMenuContent side="right" align="start" data-menu="move-to" className={cn(blockMenuSurface, "max-h-80")} {...filter.popup} {...submenuProps}>
          <MenuSearch placeholder="Move block to…" />
          <Menu.List aria-label="Move to" className={blockMenuList}>
            {rows}
          </Menu.List>
        </EditorMenuContent>
      </EditorSubmenu>
    </Menu.FilterProvider>
  );
}

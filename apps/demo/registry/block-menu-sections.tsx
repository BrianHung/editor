"use client";

import { modeOf, sequence } from "@editor-components/core";
import { type BlockRange, deleteBlock, duplicateBlock, moveBlockDown, moveBlockUp } from "@editor-components/extensions/block-actions";
import { type Palette, recentColorsOf, rememberColor, setBackground, setBlockColor, setColor } from "@editor-components/extensions/color";
import { useEditorState, useEditorView } from "@editor-components/react";
import { useState } from "react";
import {
  type BlockMenuKeysOptions,
  canSuggest,
  copyLink,
  onBlock,
  selectBlocks,
  toggleSuggesting,
  type useBlockKinds,
  useBlockMenu,
} from "@/components/ui/block-menu-state";
import { type BlockChoice, commandOf, useRunnable } from "@/components/ui/block-types";
import { ColorItems } from "@/components/ui/color-menu";
import {
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { rowIcon, useRun } from "./block-menu-parts";
import { type MoveToOptions, MoveToSubmenu } from "./block-menu-move-to";

/*
 * The sections of a block's menu. Its own parts (surface, search field, icons, footer) are in
 * block-menu-parts, a code block's rows in block-menu-code and Move to in block-menu-move-to; this
 * file exports them all.
 */

export { CodeBlockItems } from "./block-menu-code";
export { type MoveDestination, type MoveToOptions, MoveToSubmenu, useMoveTo } from "./block-menu-move-to";
export { BlockMenuFooter, blockMenuList, blockMenuSurface, type LastEdited, MenuSearch } from "./block-menu-parts";

type BlockKinds = ReturnType<typeof useBlockKinds>;

/** Turn into ▸, or while searching the kinds as rows of their own. */
export function TurnIntoSubmenu({ block, kinds, current }: { block: BlockRange } & BlockKinds) {
  const { query, submenuProps } = useBlockMenu();
  const [row, setRow] = useState<HTMLElement | null>(null);
  const run = useRun();
  const items = (
    <EditorMenuRadioGroup
      value={current.kind}
      onValueChange={(id: string) => {
        const command = commandOf(kinds.find((c) => c.type.id === id));
        if (command) run(onBlock(block, command, { text: true }));
      }}
    >
      <KindItems block={block} kinds={kinds} current={current.kind} />
    </EditorMenuRadioGroup>
  );
  if (query.trim() !== "") return items;
  return (
    <EditorSubmenu>
      <EditorSubmenuTrigger ref={setRow} icon={<EditorIcons.turnInto className={rowIcon} />}>
        Turn into
      </EditorSubmenuTrigger>
      {/* Its long list starts level with the menu's top, as Notion's does, rather than at its row,
          and moves up to stay on screen rather than hanging from the menu's foot. */}
      <EditorMenuContent
        side="right"
        align="start"
        anchor={row?.closest<HTMLElement>("[role=menu]") ?? row}
        collisionAvoidance={{ side: "flip", align: "shift" }}
        data-menu="turn-into"
        className="max-h-[min(var(--available-height),var(--editor-turn-into-menu-max-height,var(--available-height)))] w-[var(--editor-turn-into-menu-width,auto)]"
        {...submenuProps}
      >
        {items}
      </EditorMenuContent>
    </EditorSubmenu>
  );
}

/** Color ▸, or while searching the colors as rows of their own, "Brown text" and "Brown background", as Notion's are. */
export function ColorSubmenu({ block, current, palette }: { block: BlockRange; current: BlockKinds["current"]; palette?: Palette | undefined }) {
  const { query, submenuProps } = useBlockMenu();
  const schema = useEditorState((state) => state.schema);
  const recentColors = useEditorState(recentColorsOf);
  const run = useRun();
  const searching = query.trim() !== "";
  if (!schema.marks.color) return null;
  const items = (
    <ColorItems
      palette={palette}
      text={current.text}
      background={current.background}
      recent={searching ? undefined : recentColors}
      onText={(color) => {
        run(rememberColor({ kind: "color", color }));
        run(current.whole ? sequence(selectBlocks(block), setBlockColor({ color })) : onBlock(block, setColor(color), { text: true }));
      }}
      onBackground={(color) => {
        run(rememberColor({ kind: "background", color }));
        run(current.whole ? sequence(selectBlocks(block), setBlockColor({ background: color })) : onBlock(block, setBackground(color), { text: true }));
      }}
    />
  );
  if (searching) return items;
  return (
    <EditorSubmenu>
      <EditorSubmenuTrigger icon={<EditorIcons.color className={rowIcon} />}>Color</EditorSubmenuTrigger>
      <EditorMenuContent side="right" align="start" data-menu="color" className="w-[var(--editor-color-menu-width,auto)]" {...submenuProps}>
        {items}
      </EditorMenuContent>
    </EditorSubmenu>
  );
}

/** Copy link (for a block with an id), Duplicate, Move up and down, Move to (with `moveTo`), and Delete. */
export function BlockActionItems({
  block,
  linked,
  linkTo,
  moveRows,
  moveTo,
}: { block: BlockRange; linked: boolean; moveRows: boolean; moveTo?: MoveToOptions | undefined } & Pick<BlockMenuKeysOptions, "linkTo">) {
  const view = useEditorView();
  const run = useRun();
  return (
    <>
      {linked && (
        <EditorMenuItem icon={<EditorIcons.link className={rowIcon} />} shortcut="⌘⌃L" onClick={() => view && copyLink(view.state, block, linkTo)}>
          Copy link to block
        </EditorMenuItem>
      )}
      <EditorMenuItem icon={<EditorIcons.copy className={rowIcon} />} shortcut="⌘D" onClick={() => run(onBlock(block, duplicateBlock))}>
        Duplicate
      </EditorMenuItem>
      {moveRows && (
        <>
          <EditorMenuItem
            icon={<EditorIcons.moveUp className={rowIcon} />}
            shortcut="⌘⇧↑"
            disabled={block.startIndex === 0}
            onClick={() => run(onBlock(block, moveBlockUp))}
          >
            Move up
          </EditorMenuItem>
          <EditorMenuItem
            icon={<EditorIcons.moveDown className={rowIcon} />}
            shortcut="⌘⇧↓"
            disabled={block.endIndex >= block.parent.childCount}
            onClick={() => run(onBlock(block, moveBlockDown))}
          >
            Move down
          </EditorMenuItem>
        </>
      )}
      {moveTo && <MoveToSubmenu block={block} destinations={moveTo.destinations} />}
      <EditorMenuItem icon={<EditorIcons.trash className={rowIcon} />} shortcut="Del" onClick={() => run(onBlock(block, deleteBlock))}>
        Delete
      </EditorMenuItem>
    </>
  );
}

/** The host's Comment, and Suggest edits, which switches the editor between editing and suggesting. */
export function ReviewItems({ block, onComment, suggestEdits }: { block: BlockRange } & Pick<BlockMenuKeysOptions, "onComment" | "suggestEdits">) {
  const view = useEditorView();
  const suggesting = useEditorState((state) => (suggestEdits && canSuggest(state) ? modeOf(state) === "suggest" : null));
  const run = useRun();
  return (
    <>
      {onComment && (
        <EditorMenuItem icon={<EditorIcons.comment className={rowIcon} />} shortcut="⌘⇧M" onClick={() => view && onComment(block, view)}>
          Comment
        </EditorMenuItem>
      )}
      {suggesting !== null && (
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.suggest className={rowIcon} />}
          aria-keyshortcuts="Meta+Shift+Alt+X"
          checked={suggesting}
          onCheckedChange={() => run(toggleSuggesting)}
        >
          Suggest edits
        </EditorMenuCheckboxItem>
      )}
    </>
  );
}

/** "Turn into"'s items, each enabled while its command can run on the block or it is the `current` kind. */
function KindItems({ block, kinds, current }: { block: BlockRange; kinds: BlockChoice[]; current: string | null }) {
  const runnable = useRunnable(kinds, (state, command) => onBlock(block, command, { text: true })(state));
  return kinds.map((choice) => (
    <EditorMenuRadioItem
      key={choice.type.id}
      value={choice.type.id}
      closeOnClick
      disabled={choice.type.id !== current && !runnable.includes(choice.type.id)}
      icon={choice.icon && <choice.icon className={rowIcon} />}
    >
      {choice.label}
    </EditorMenuRadioItem>
  ));
}

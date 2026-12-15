import { isBlockSelection } from "@editor-components/block-selection";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import { useEditorState } from "@editor-components/react";

/** What `useSelectedBlocks` returns while blocks are selected: their range, and how many there are. */
export interface UseSelectedBlocks extends BlockRange {
  count: number;
}

/**
 * The blocks selected as blocks, or null while the selection is text: for a count ("3 blocks"), or a
 * toolbar that acts on blocks. They are the selection's own, as its decorations and announcements
 * count them: both items of a list are two blocks, not the list. Re-renders only when they change.
 */
export function useSelectedBlocks(): UseSelectedBlocks | null {
  return useEditorState(
    ({ selection }): UseSelectedBlocks | null => {
      if (!isBlockSelection(selection)) return null;
      const { from, to, $from, $to } = selection;
      // Grown up into the block above, it spans their shared parent's children from that block on.
      const depth = $from.sharedDepth(to);
      const startIndex = $from.index(depth);
      const endIndex = $to.indexAfter(depth);
      return { from, to, parent: $from.node(depth), startIndex, endIndex, count: selection.blocks.length };
    },
    (a, b) => a?.from === b?.from && a?.to === b?.to && a?.parent === b?.parent,
  );
}

import { isBlockSelection } from "@editor-components/block-selection";
import { type BlockRange, blockRangeOf } from "@editor-components/extensions/block-actions";
import { useEditorState } from "@editor-components/react";

/** What `useSelectedBlocks` returns while blocks are selected: their range, and how many there are. */
export interface UseSelectedBlocks extends BlockRange {
  count: number;
}

/**
 * The blocks selected as blocks, or null while the selection is text: for a count ("3 blocks"), or a
 * toolbar that acts on blocks. Re-renders only when they change.
 */
export function useSelectedBlocks(): UseSelectedBlocks | null {
  return useEditorState(
    (state): UseSelectedBlocks | null => {
      const range = isBlockSelection(state.selection) ? blockRangeOf(state) : null;
      return range ? { ...range, count: range.endIndex - range.startIndex } : null;
    },
    (a, b) => a?.from === b?.from && a?.to === b?.to && a?.parent === b?.parent,
  );
}

import { selectedBlocks } from "@editor-components/block-selection";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import { useEditorState } from "@editor-components/react";

/**
 * The blocks selected as blocks, or null while the selection is text: for a count ("3 blocks"), or a
 * toolbar that acts on blocks. Re-renders only when they change.
 */
export function useSelectedBlocks(): (BlockRange & { count: number }) | null {
  return useEditorState(
    (state) => {
      const range = selectedBlocks(state);
      return range ? { ...range, count: range.endIndex - range.startIndex } : null;
    },
    (a, b) => a?.from === b?.from && a?.to === b?.to && a?.parent === b?.parent,
  );
}

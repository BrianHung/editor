import { type BlockType, blockTypesOf } from "@editor-components/core";
import { createContext, useContext, useMemo } from "react";
import { useEditorState } from "./hooks";

/** Words for block types, by id, in place of each type's own English: `{ "heading-1": { title: "Titre 1" } }`. */
export type BlockTypeLabels = Readonly<Record<string, { title?: string; description?: string }>>;

/** No words of its own: each block type's `title` and `description`. */
export const defaultBlockTypeLabels: BlockTypeLabels = {};

/** Other words for block types: wrap the editor in `<BlockTypeLabels.Provider value={…}>`. */
export const BlockTypeLabels = createContext<BlockTypeLabels>(defaultBlockTypeLabels);

/**
 * The kinds of block the editor offers (`blockTypesOf`), in the words of the nearest
 * `BlockTypeLabels`: what a `/` menu, a block's "Turn into" and a toolbar's block menu list.
 */
export function useBlockTypes(): readonly BlockType[] {
  const types = useEditorState(blockTypesOf);
  const labels = useContext(BlockTypeLabels);
  return useMemo(
    () =>
      types.map((type) => {
        const words = labels[type.id];
        return words ? { ...type, title: words.title ?? type.title, description: words.description ?? type.description } : type;
      }),
    [types, labels],
  );
}

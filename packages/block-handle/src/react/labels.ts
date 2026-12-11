import { createContext } from "react";

/** The words the block handle's parts say. */
export interface BlockHandleLabels {
  /** The button that adds a block. */
  add: string;
  /** The button that drags the block and opens its menu. */
  drag: string;
}

/** The English labels. */
export const defaultBlockHandleLabels: BlockHandleLabels = {
  add: "Add a block below",
  drag: "Block options",
};

/** Other words for the block handle: `<BlockHandleLabels.Provider value={{ ...defaultBlockHandleLabels, … }}>`. */
export const BlockHandleLabels = createContext<BlockHandleLabels>(defaultBlockHandleLabels);

import { createContext, useContext, useMemo } from "react";

/** The words the block handle's parts say. */
export interface BlockHandleLabels {
  /** The button that adds a block. */
  add: string;
  /** The button that drags the block and opens its menu. */
  drag: string;
}

/** The English words. */
const english: BlockHandleLabels = {
  add: "Add a block below",
  drag: "Block options",
};

/** Other words for any of them: `<BlockHandleLabels.Provider value={{ … }}>`; the rest stay English. */
export const BlockHandleLabels = createContext<Partial<BlockHandleLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useBlockHandleLabels(): BlockHandleLabels {
  const words = useContext(BlockHandleLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}

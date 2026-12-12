import { createContext, useContext, useMemo } from "react";

/** The words an equation shows when it has nothing to render. */
export interface MathLabels {
  /** An inline equation with no source. */
  emptyInline: string;
  /** A block equation with no source. */
  emptyBlock: string;
  /** An inline equation whose source doesn't parse. A block shows KaTeX's message instead. */
  invalidInline: string;
}

/** The English words. */
const english: MathLabels = {
  emptyInline: "New equation",
  emptyBlock: "Add a TeX equation",
  invalidInline: "Invalid equation",
};

/** Other words for any of them: `<MathLabels.Provider value={{ … }}>`; the rest stay English. */
export const MathLabels = createContext<Partial<MathLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useMathLabels(): MathLabels {
  const words = useContext(MathLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}

import { createContext } from "react";

/** The words an equation shows when it has nothing to render. */
export interface MathLabels {
  /** An inline equation with no source. */
  emptyInline: string;
  /** A block equation with no source. */
  emptyBlock: string;
  /** An inline equation whose source doesn't parse. A block shows KaTeX's message instead. */
  invalidInline: string;
}

/** The English labels. */
export const defaultMathLabels: MathLabels = {
  emptyInline: "New equation",
  emptyBlock: "Add a TeX equation",
  invalidInline: "Invalid equation",
};

/** Other words for the empty and invalid states: wrap the editor in `<MathLabels.Provider value={…}>`. */
export const MathLabels = createContext<MathLabels>(defaultMathLabels);

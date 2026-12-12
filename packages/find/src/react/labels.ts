import { createContext, useContext, useMemo } from "react";

/** The words the find bar's parts show and announce. Replace them with `<FindLabels.Provider>`. */
export interface FindLabels {
  /** The bar's landmark, and the find field's name and placeholder. */
  find: string;
  /** The replacement field's name and placeholder, and the Replace button's name. */
  replace: string;
  replaceAll: string;
  next: string;
  previous: string;
  close: string;
  caseSensitive: string;
  wholeWord: string;
  regex: string;
  /** How the count reads, shown and announced: "3 of 12", or "No results". `current` is 0 while no match is selected. */
  count: (current: number, total: number) => string;
}

/** The English words. */
const english: FindLabels = {
  find: "Find",
  replace: "Replace",
  replaceAll: "Replace all",
  next: "Next match",
  previous: "Previous match",
  close: "Close",
  caseSensitive: "Match case",
  wholeWord: "Match whole word",
  regex: "Use regular expression",
  count: (current, total) => (total ? `${current} of ${total}` : "No results"),
};

/** Other words for any of them: `<FindLabels.Provider value={{ … }}>`; the rest stay English. */
export const FindLabels = createContext<Partial<FindLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useFindLabels(): FindLabels {
  const words = useContext(FindLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}

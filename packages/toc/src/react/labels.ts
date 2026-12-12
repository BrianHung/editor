import { createContext, useContext, useMemo } from "react";

/** The words a table of contents says. */
export interface TableOfContentsLabels {
  /** Its name, for screen readers. */
  label: string;
  /** What it shows while the document has no headings. */
  empty: string;
}

/** The English words. */
const english: TableOfContentsLabels = {
  label: "Table of contents",
  empty: "Add headings to create a table of contents.",
};

/** Other words for any of them: `<TableOfContentsLabels.Provider value={{ … }}>`; the rest stay English. */
export const TableOfContentsLabels = createContext<Partial<TableOfContentsLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useTableOfContentsLabels(): TableOfContentsLabels {
  const words = useContext(TableOfContentsLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}

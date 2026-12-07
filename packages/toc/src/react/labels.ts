import { createContext } from "react";

/** The words a table of contents says. */
export interface TableOfContentsLabels {
  /** Its name, for screen readers. */
  label: string;
  /** What it shows while the document has no headings. */
  empty: string;
}

/** The English labels. */
export const defaultTableOfContentsLabels: TableOfContentsLabels = {
  label: "Table of contents",
  empty: "Add headings to create a table of contents.",
};

/** Other words for a table of contents: wrap the editor in `<TableOfContentsLabels.Provider value={…}>`. */
export const TableOfContentsLabels = createContext<TableOfContentsLabels>(defaultTableOfContentsLabels);

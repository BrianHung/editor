import type { TableAxis } from "@editor-components/table";
import { createContext, useContext, useMemo } from "react";

/** The words the table controls announce. Replace them with `<TableControlsLabels.Provider>`. */
export interface TableControlsLabels {
  /** A grip's name: "Row 2 options", "Column 1 options". `index` counts from 0. */
  grip: (axis: TableAxis, index: number) => string;
  /** The "+" bar under the table. */
  addRow: string;
  /** The "+" bar at the table's right. */
  addColumn: string;
}

/** The English words. */
const english: TableControlsLabels = {
  grip: (axis, index) => `${axis === "row" ? "Row" : "Column"} ${index + 1} options`,
  addRow: "Add a row",
  addColumn: "Add a column",
};

/** Other words for any of them: `<TableControlsLabels.Provider value={{ … }}>`; the rest stay English. */
export const TableControlsLabels = createContext<Partial<TableControlsLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useTableControlsLabels(): TableControlsLabels {
  const words = useContext(TableControlsLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}

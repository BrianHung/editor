import * as props from "./props.ts";

const tables = props as unknown as Record<string, string[][]>;

/** Each part of a headless namespace that has `data-*` attributes, and its rows, in the parts table's order. */
export function partsData(key: string): [string, string[][]][] {
  const parts = tables[`${key}Parts`];
  if (!parts) throw new Error(`No headless parts "${key}"`);
  return parts.flatMap(([name = ""]) => {
    const part = name.replace(/`/g, "");
    const rows = tables[`${key}${part.split(".")[1] ?? ""}Data`];
    return rows?.length ? [[part, rows] as [string, string[][]]] : [];
  });
}

import { AttrTable } from "@brianhung/docs-ui";

/** The CSS variables a part sets, from its `…CssVars`, or a line saying it sets none. */
export function PartCssVars({ rows }: { rows: string[][] }) {
  if (!rows.length) return <p>It sets no CSS variables.</p>;
  return <AttrTable head={["Variable", "Default", "Description"]} rows={rows} />;
}

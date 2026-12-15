import { AttrTable } from "@brianhung/docs-ui";
import { cssVariables } from "@/docs/props";

export const CSS_VARIABLES_HEAD = ["Variable", "Default (light / dark)"];

/** The CSS variables a page's parts read, a table per part, generated from the parts' source. */
export function CssVariables({ page }: { page: string }) {
  const parts = Object.entries(cssVariables[page] ?? {});
  if (!parts.length) throw new Error(`No CSS variables for "${page}"`);
  return (
    <div className="flex flex-col gap-4">
      {parts.map(([part, rows]) => (
        <div key={part} className="flex flex-col gap-2">
          {parts.length > 1 && <p className="font-medium text-sm">{part}</p>}
          <AttrTable head={CSS_VARIABLES_HEAD} rows={rows} />
        </div>
      ))}
    </div>
  );
}

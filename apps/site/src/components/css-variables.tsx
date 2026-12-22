import { AttrTable } from "@brianhung/docs-ui";
import { cssVariables } from "@/docs/props";

export const CSS_VARIABLES_HEAD = ["Variable", "Default (light / dark)"];

/**
 * The CSS variables a page's parts read, a table per part, generated from the parts' source. A
 * component with none of its own is themed only through shadcn's variables, and says so.
 */
export function CssVariables({ page }: { page: string }) {
  const parts = Object.entries(cssVariables[page] ?? {});
  if (!parts.length) return <p>None of its own: it is themed through shadcn's variables, so a shadcn theme styles it.</p>;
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

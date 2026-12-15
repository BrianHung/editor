import { AttrTable, H3 } from "@brianhung/docs-ui";
import { tokenTables } from "@/docs/props";

export const TOKEN_HEAD = ["Token", "Default (light / dark)", "What it styles"];
export const familyTitle = (family: string) => `${family[0]?.toUpperCase()}${family.slice(1)}`;

/** Every design token, a table per family, from tokens.css. */
export function TokenTables() {
  return (
    <div className="flex flex-col gap-6">
      {Object.entries(tokenTables).map(([family, rows]) => (
        <div key={family} className="flex flex-col gap-3">
          <H3 id={`tokens-${family}`}>{familyTitle(family)}</H3>
          <AttrTable head={TOKEN_HEAD} rows={rows} />
        </div>
      ))}
    </div>
  );
}

import { AttrTable, H3 } from "@brianhung/docs-ui";
import { tokenTables } from "@/docs/props";

export const TOKEN_HEAD = ["Token", "Default (light / dark)", "What it styles"];

/** Every design token, a table per group, from the token table. */
export function TokenTables() {
  return (
    <div className="flex flex-col gap-6">
      {Object.entries(tokenTables).map(([heading, rows]) => (
        <div key={heading} className="flex flex-col gap-3">
          <H3 id={`tokens-${heading.split(/[:(]/)[0]?.trim().toLowerCase().replace(/\W+/g, "-")}`}>{heading}</H3>
          <AttrTable head={TOKEN_HEAD} rows={rows} />
        </div>
      ))}
    </div>
  );
}

import { C, PropsTable as Table } from "@brianhung/docs-ui";
import Link from "next/link";
import type { ComponentProps } from "react";

/** docs-ui's props table, with a link to what `render` takes under any table that has it. */
export function PropsTable({ rows }: ComponentProps<typeof Table>) {
  const render = rows.some((row) => row.description?.includes("`RenderProp`"));
  return (
    <>
      <Table rows={rows} />
      {render && (
        <p className="mt-2 text-[13px] text-muted-foreground">
          <C>render</C> takes an element or a function of the part's props: <Link href="/docs/api-conventions/#render">RenderProp</Link>.
        </p>
      )}
    </>
  );
}

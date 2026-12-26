import type { ComponentProps } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/*
 * A Markdown table (`| a | b |`) on docs-ui's table parts, drawn as its `AttrTable` and `PropsTable`
 * are: a rounded border that scrolls sideways, a muted header row, and 13px cells that wrap.
 */
export const markdownTable = {
  table: (props: ComponentProps<"table">) => (
    <div className="rounded-xl border border-border">
      <Table {...props} />
    </div>
  ),
  thead: (props: ComponentProps<"thead">) => <TableHeader {...props} className="bg-muted/50" />,
  tbody: TableBody,
  tr: (props: ComponentProps<"tr">) => <TableRow {...props} className="hover:bg-transparent" />,
  th: (props: ComponentProps<"th">) => <TableHead {...props} className="h-10 px-4 text-[13px] text-muted-foreground" />,
  td: (props: ComponentProps<"td">) => (
    <TableCell {...props} className="px-4 py-3 align-top text-[13px] leading-5 whitespace-normal text-muted-foreground first:text-foreground" />
  ),
};

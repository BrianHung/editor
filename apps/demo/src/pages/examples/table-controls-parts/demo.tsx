import { Popover } from "@base-ui/react/popover";
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor, usePortalContainer } from "@editor-components/react";
import { table, type TableAxis } from "@editor-components/table";
import { TableControls, tableAnchor, type UseTableControls, useTableControls } from "@editor-components/table/react";
import type { ReactNode } from "react";
import { editorText } from "@/components/editor-text";
import { useFinalFocus } from "@/components/ui/editor-popover";

const extension = union(basicSetup(), editorText, table());

const content = `
  <table>
    <tr><th>Milestone</th><th>Owner</th></tr>
    <tr><td>Design review</td><td>Ada</td></tr>
    <tr><td>Beta</td><td>Grace</td></tr>
  </table>
  <p></p>
`;

/** A part placed against the hovered table, where `tableAnchor` says. */
function Placed({ controls, part, axis, children }: { controls: UseTableControls; part: "grip" | "add"; axis: TableAxis; children: ReactNode }) {
  const finalFocus = useFinalFocus();
  const container = usePortalContainer();
  const anchor = controls.hovered ? tableAnchor(controls.hovered, part, axis, controls.dragging) : null;
  const side = part === "grip" ? (axis === "row" ? "left" : "top") : axis === "row" ? "bottom" : "right";
  return (
    <Popover.Root open={!!anchor}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={anchor ?? undefined}
          side={side}
          align={part === "add" ? "start" : "center"}
          sideOffset={part === "add" ? 2 : -8}
          collisionAvoidance={{ side: "none", align: "none" }}
          className="z-40"
        >
          <Popover.Popup initialFocus={false} finalFocus={finalFocus} role="presentation" className="outline-none">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const grip =
  "flex items-center justify-center rounded border bg-background text-[10px] text-muted-foreground data-active:bg-foreground data-active:text-background";
const add = "flex items-center justify-center rounded bg-muted text-muted-foreground text-xs hover:bg-foreground/15";

function Controls() {
  const controls = useTableControls();
  return (
    <TableControls.Root value={controls}>
      <Placed controls={controls} part="grip" axis="row">
        <TableControls.Grip axis="row" className={`${grip} h-5 w-3.5 cursor-grab`}>
          ⋮
        </TableControls.Grip>
      </Placed>
      <Placed controls={controls} part="grip" axis="column">
        <TableControls.Grip axis="column" className={`${grip} h-3.5 w-5 cursor-grab`}>
          ⋯
        </TableControls.Grip>
      </Placed>
      <Placed controls={controls} part="add" axis="row">
        <TableControls.Add axis="row" className={`${add} h-4 w-(--anchor-width)`}>
          +
        </TableControls.Add>
      </Placed>
      <Placed controls={controls} part="add" axis="column">
        <TableControls.Add axis="column" className={`${add} h-(--anchor-height) w-4`}>
          +
        </TableControls.Add>
      </Placed>
    </TableControls.Root>
  );
}

export function TableControlsPartsDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content
        aria-label="Table controls parts demo"
        className="w-full max-w-xl rounded-lg border p-8 [&_td]:border [&_td]:px-2 [&_th]:border [&_th]:px-2 [&_th]:text-left"
      />
      <Controls />
    </Editor.Root>
  );
}

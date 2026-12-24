import { AttrTable } from "@brianhung/docs-ui";
import { partsData } from "@/docs/parts-data";

/** The `data-*` attributes of the headless parts a styled component is built on, a table per part. */
export function PartsData({ parts }: { parts: string }) {
  return (
    <div className="flex flex-col gap-4">
      {partsData(parts).map(([part, rows]) => (
        <div key={part} className="flex flex-col gap-2">
          <p className="font-medium font-mono text-sm">{part}</p>
          <AttrTable head={["Attribute", "Type", "Description"]} type rows={rows} />
        </div>
      ))}
    </div>
  );
}

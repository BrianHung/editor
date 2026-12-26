import { basicSetup } from "@editor-components/basic";
import { decorationAttributes } from "@editor-components/core";
import { find } from "@editor-components/find";
import { Find, useFind } from "@editor-components/find/react";
import { Editor } from "@editor-components/react";
import { editorText } from "@/components/editor-text";

// The matches, by the names find draws them with.
const matches = decorationAttributes.of({
  "search-match": { class: "bg-yellow-100 dark:bg-yellow-900" },
  "search-match-active": { class: "bg-yellow-300 dark:bg-yellow-700" },
});

const extension = [basicSetup(), editorText, find(), matches];

const button = "rounded px-1.5 py-0.5 text-xs hover:bg-muted data-selected:bg-foreground data-selected:text-background data-disabled:opacity-40";

function FindBar() {
  const find = useFind();
  if (!find.open)
    return (
      <button type="button" className="self-start rounded-md border px-2 py-1 text-sm" onClick={find.show}>
        Find ⌘F
      </button>
    );
  return (
    <Find.Root value={find} className="flex flex-wrap items-center gap-1 rounded-lg border p-1.5 text-sm data-invalid:border-red-500">
      <Find.Input className="min-w-0 flex-1 rounded border px-2 py-0.5 outline-none data-invalid:text-red-600" />
      <Find.Toggle option="caseSensitive" className={button}>
        Aa
      </Find.Toggle>
      <Find.Toggle option="wholeWord" className={button}>
        W
      </Find.Toggle>
      <Find.Toggle option="regexp" className={button}>
        .*
      </Find.Toggle>
      <Find.Count className="px-1 text-muted-foreground text-xs tabular-nums data-empty:text-red-600" />
      <Find.Previous className={button}>↑</Find.Previous>
      <Find.Next className={button}>↓</Find.Next>
      <Find.Close className={button}>✕</Find.Close>
    </Find.Root>
  );
}

export function FindPartsDemo() {
  return (
    <Editor.Root
      extensions={extension}
      defaultContent="<p>The editor keeps the text. The text keeps its marks. Find a word in it, then step through each match.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-2">
        <FindBar />
        <Editor.Content aria-label="Find parts demo" className="rounded-lg border p-4" />
      </div>
    </Editor.Root>
  );
}

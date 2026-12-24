import { type CompletionSource, autocompletion } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import type { MenuCompletion } from "@/components/ui/autocomplete-row";
import { editorText } from "@/components/editor-text";

const fruit: MenuCompletion[] = [
  { label: "Apple", detail: "Red or green", section: "Fruit" },
  { label: "Banana", detail: "Yellow", section: "Fruit" },
  { label: "Cherry", detail: "Small and red", section: "Fruit" },
  { label: "Carrot", detail: "Orange", section: "Vegetables" },
  { label: "Celery", detail: "Green", section: "Vegetables" },
];

// A list for `:`, filtered as you type: each pick replaces the query with its label.
const produce: CompletionSource<MenuCompletion> = (context) => {
  const at = context.trigger(":");
  return at && { from: at.from, queryFrom: at.queryFrom, options: fruit, validFor: /^\w*$/ };
};

const extension = union(basicSetup(), editorText, autocompletion({ sources: [produce] }));

export function AutocompleteMenuDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Type : and a letter, such as :c, then pick with the arrows and Enter.</p><p></p>">
      <Editor.Content aria-label="Autocomplete menu demo" className="min-h-24 w-full max-w-xl" />
      <AutocompleteMenu trigger=":" aria-label="Produce" />
    </Editor.Root>
  );
}

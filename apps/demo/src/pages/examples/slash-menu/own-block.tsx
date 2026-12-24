import { basicSetup } from "@editor-components/basic";
import { insertNode, nodeSpecs, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { placeholder } from "@editor-components/extensions/placeholder";
import { Editor } from "@editor-components/react";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

const note = nodeSpecs.of({
  note: {
    group: "block",
    content: "inline*",
    parseDOM: [{ tag: "aside" }],
    toDOM: () => ["aside", { "data-node": "note", class: "my-2 rounded-md border-l-4 border-amber-400 bg-amber-400/10 px-3 py-2" }, 0],
  },
});

const extension = union(
  basicSetup(),
  editorText,
  placeholder({ text: "Type '/note'" }),
  note,
  blockType.of({ id: "note", title: "Note", group: "text", icon: "callout", keywords: ["aside"], node: "note", insert: insertNode("note") }),
);

export function SlashMenuOwnBlock() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Type /note on the empty line for the app's own block.</p><p></p>">
      <Editor.Content aria-label="Slash menu with a block of the app's" className="min-h-24 w-full max-w-xl" />
      <SlashMenu />
    </Editor.Root>
  );
}

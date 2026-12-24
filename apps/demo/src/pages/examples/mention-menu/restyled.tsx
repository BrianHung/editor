import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { mentions } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import type { CSSProperties } from "react";
import { type Mentionable, MentionMenu } from "@/components/ui/mention-menu";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, mentions());

const people: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
];

// shadcn's variables on an element restyle what is inside it: a mention's chip is --muted, the
// menu's highlighted row --accent and its corners --radius. The chip's own shape is a class's.
const theme = { "--muted": "rgb(124 58 237 / 0.12)", "--accent": "rgb(124 58 237 / 0.12)", "--radius": "1rem" } as CSSProperties;

export function MentionMenuRestyled() {
  return (
    <div
      style={theme}
      className="w-full max-w-xl [&_[data-node=mention]]:rounded-full [&_[data-node=mention]]:px-[0.4em] [&_[data-node=mention]]:text-[#6d28d9] [&_[data-slot=mention-prefix]]:opacity-50"
    >
      <Editor.Root
        extension={extension}
        defaultContent={`<p>Ask <span data-node="mention" data-kind="person" data-id="ada" data-label="Ada Lovelace">@Ada Lovelace</span> to review it, or type @ for the menu.</p>`}
      >
        <Editor.Content aria-label="Restyled mentions" className="min-h-24 w-full" />
        <MentionMenu sections={[{ items: people }]} />
      </Editor.Root>
    </div>
  );
}

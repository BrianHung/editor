import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import type { CSSProperties } from "react";
import { type Mentionable, MentionMenu } from "@/components/ui/mention-menu";

const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews());

const people: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
];

const tokens = {
  "--editor-mention-background": "rgb(124 58 237 / 0.12)",
  "--editor-mention-foreground": "#6d28d9",
  "--editor-mention-radius": "9999px",
  "--editor-mention-padding": "0 0.4em",
  "--editor-mention-prefix-opacity": "0.5",
  "--editor-menu-radius": "14px",
  "--editor-menu-highlight": "rgb(124 58 237 / 0.12)",
} as CSSProperties;

export function MentionMenuRestyled() {
  return (
    <div style={tokens} className="w-full max-w-xl">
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

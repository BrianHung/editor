import { Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension, definePlaceholder } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { MentionMenu, type Person } from "@/components/ui/mention-menu";

const extension = union(
  withPriority(defineTrigger({ chars: { "@": "mention" }, spaced: ["mention"] }), Priority.high),
  defineBasicExtension(),
  defineMentions(),
  defineMentionViews(),
  definePlaceholder({ text: "Type '@' to mention someone" }),
);

const people: Person[] = [
  { id: "ada", name: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", name: "Grace Hopper", detail: "Compilers" },
  { id: "alan", name: "Alan Turing", detail: "Research" },
  { id: "katherine", name: "Katherine Johnson", detail: "Trajectories" },
];

export function MentionMenuDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Ask someone to review this.</p><p></p>">
      <Editor.Content aria-label="Mention menu demo" className="min-h-24 w-full max-w-xl" />
      <MentionMenu people={people} />
    </Editor.Root>
  );
}

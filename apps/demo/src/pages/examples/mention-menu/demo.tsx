import { union } from "@editor-components/core";
import { placeholder } from "@editor-components/extensions/placeholder";
import { basicSetup } from "@editor-components/basic";
import { mentions } from "@editor-components/mentions";
import { dateMentions } from "@editor-components/mentions/dates";
import { defineDateMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { type MentionSection, MentionMenu } from "@/components/ui/mention-menu";

const extension = union(
  basicSetup(),
  mentions(),
  dateMentions(),
  defineDateMentionViews(),
  placeholder({ text: "Type '@' to mention a person, page, issue or day" }),
);

const sections: MentionSection[] = [
  {
    name: "People",
    items: [
      { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
      { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
      { id: "alan", kind: "person", label: "Alan Turing", detail: "Research" },
    ],
  },
  {
    name: "Pages",
    items: [
      { id: "roadmap", kind: "page", label: "Roadmap", icon: "🗺️" },
      { id: "notes", kind: "page", label: "Meeting notes", icon: "📓" },
    ],
  },
  {
    name: "Issues",
    items: [
      { id: "eng-123", kind: "issue", label: "Menus open at the caret", identifier: "ENG-123" },
      { id: "eng-131", kind: "issue", label: "Keyboard focus stays in the text", identifier: "ENG-131" },
    ],
  },
];

export function MentionMenuDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Ask someone to review this.</p><p></p>">
      <Editor.Content aria-label="Mentions demo" className="min-h-24 w-full max-w-xl" />
      <MentionMenu sections={sections} dates />
    </Editor.Root>
  );
}

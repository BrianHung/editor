import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { type Mentionable, type MentionSection, MentionMenu } from "@/components/ui/mention-menu";

const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews(), definePlaceholder({ text: "Type '@' and a few letters of an issue" }));

const issues: Mentionable[] = [
  { id: "eng-101", kind: "issue", label: "Paste keeps the list's numbering", identifier: "ENG-101" },
  { id: "eng-117", kind: "issue", label: "Tables scroll sideways on a phone", identifier: "ENG-117" },
  { id: "eng-123", kind: "issue", label: "Menus open at the caret", identifier: "ENG-123" },
  { id: "eng-131", kind: "issue", label: "Keyboard focus stays in the text", identifier: "ENG-131" },
];

// Stands in for a server: slow, and abandoned when the query moves on.
const searchIssues = (query: string, signal: AbortSignal) =>
  new Promise<Mentionable[]>((resolve, reject) => {
    const timer = setTimeout(() => {
      const q = query.toLowerCase();
      resolve(issues.filter((issue) => `${issue.identifier} ${issue.label}`.toLowerCase().includes(q)));
    }, 400);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

const sections: MentionSection[] = [{ name: "Issues", search: searchIssues }];

export function MentionMenuSearch() {
  return (
    <Editor.Root extension={extension}>
      <Editor.Content aria-label="Mentions found by a search" className="min-h-24 w-full max-w-xl" />
      <MentionMenu sections={sections} empty="No issues match" />
    </Editor.Root>
  );
}

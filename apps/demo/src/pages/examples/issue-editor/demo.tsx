import { useState } from "react";
import { definePage, PageEditor } from "@/components/page-editor";
import type { Mentionable } from "@/components/ui/mention-menu";
import { IssueComments } from "./parts/comments";
import { type Issue, IssueProperties } from "./parts/properties";

/** What `@` offers, in the description and the comments: people and other issues. */
const mentionable: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "Platform" },
  { id: "eng-41", kind: "issue", identifier: "ENG-41", label: "Retry loop on flaky connections", status: "in-progress" },
  { id: "eng-12", kind: "issue", identifier: "ENG-12", label: "Saving offline drafts", status: "done" },
];

// The title is the document's first node, so it moves, undoes and syncs with the description.
const extension = definePage({ title: "Issue title", placeholder: "Add a description, or type '/' for blocks…" });

export function IssueEditorDemo() {
  const [issue, setIssue] = useState<Issue>({ status: "In progress", priority: "High", assignee: "Ada Lovelace", labels: ["Bug"], due: undefined });
  return (
    <div className="grid w-full max-w-3xl gap-6 md:grid-cols-[1fr_14rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <PageEditor
          extension={extension}
          className="pl-10"
          aria-label="Issue"
          mentions={[
            { name: "People", items: mentionable.filter((m) => m.kind === "person") },
            { name: "Issues", items: mentionable.filter((m) => m.kind === "issue") },
          ]}
          defaultContent="<h1 data-node='title'>Two saves at once lose an edit</h1><p>When two tabs save within a second, the first edit is lost. Probably the same cause as <strong>ENG-41</strong>.</p><ul><li><p>Reproduce with two tabs</p></li><li><p>Compare the saved versions</p></li></ul>"
        />
        <div className="pl-10">
          <IssueComments mentionable={mentionable} />
        </div>
      </div>
      <IssueProperties issue={issue} onChange={setIssue} />
    </div>
  );
}

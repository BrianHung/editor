import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { type LinkPreviewTarget, LinkPreview } from "@/components/ui/link-preview";
import { PagePreview } from "@/components/ui/page-preview";

const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews());

const content = `
  <p>Rest the pointer on <span data-node="mention" data-kind="page" data-id="roadmap" data-icon="🗺️">Roadmap</span>, on <span data-node="mention" data-kind="person" data-id="ada">Ada Lovelace</span>, or on <a href="https://prosemirror.net">this link</a>.</p>
`;

// Your app looks these up: a page from its store, a person from the directory.
const pages: Record<string, { title: string; content: string }> = {
  roadmap: {
    title: "🗺️ Roadmap",
    content:
      "<h1>🗺️ Roadmap</h1><p>What ships this quarter, and what waits for the next one.</p><h2>This quarter</h2><ul><li><p>Comments on any block</p></li><li><p>Offline editing</p></li><li><p>Faster search</p></li></ul><h2>Next</h2><p>Templates, and pages shared outside the team.</p>",
  },
};
const people: Record<string, { name: string; role: string }> = { ada: { name: "Ada Lovelace", role: "Engineering" } };

async function preview(target: LinkPreviewTarget) {
  if (target.kind === "link") return <p className="truncate text-editor-menu-muted">{target.href}</p>;
  await new Promise((resolve) => setTimeout(resolve, 300));
  const page = target.mentionKind === "page" ? pages[target.id] : undefined;
  if (page) return <PagePreview content={page.content} label={page.title} />;
  const person = people[target.id];
  return person ? (
    <>
      <p className="font-medium">{person.name}</p>
      <p className="text-editor-menu-muted">{person.role}</p>
    </>
  ) : null;
}

export function LinkPreviewDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Link preview demo" className="w-full max-w-xl" />
      <LinkPreview className="w-auto">{preview}</LinkPreview>
    </Editor.Root>
  );
}

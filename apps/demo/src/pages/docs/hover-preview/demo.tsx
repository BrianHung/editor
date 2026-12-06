import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { HoverPreview, type PreviewTarget } from "@/components/ui/hover-preview";

const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews());

const content = `
  <p>Rest the pointer on <span data-mention data-kind="page" data-id="roadmap" data-icon="🗺️">Roadmap</span>, on <span data-mention data-kind="person" data-id="ada">Ada Lovelace</span>, or on <a href="https://prosemirror.net">this link</a>.</p>
`;

// Your app looks these up: a page from its store, a person from the directory.
const pages: Record<string, { title: string; text: string }> = {
  roadmap: { title: "🗺️ Roadmap", text: "What ships this quarter, and what waits for the next one." },
};
const people: Record<string, { name: string; role: string }> = { ada: { name: "Ada Lovelace", role: "Engineering" } };

async function preview(target: PreviewTarget) {
  if (target.kind === "link") return <p className="truncate text-editor-menu-muted">{target.href}</p>;
  await new Promise((resolve) => setTimeout(resolve, 300));
  const page = target.mentionKind === "page" ? pages[target.id] : undefined;
  if (page) {
    return (
      <>
        <p className="font-medium">{page.title}</p>
        <p className="mt-1 text-editor-menu-muted">{page.text}</p>
      </>
    );
  }
  const person = people[target.id];
  return person ? (
    <>
      <p className="font-medium">{person.name}</p>
      <p className="text-editor-menu-muted">{person.role}</p>
    </>
  ) : null;
}

export function HoverPreviewDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Hover preview demo" className="w-full max-w-xl" />
      <HoverPreview>{preview}</HoverPreview>
    </Editor.Root>
  );
}

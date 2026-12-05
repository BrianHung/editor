import { PageEditor } from "@/components/ui/page-editor";

const CONTENT = `<h1>Launch plan</h1><p>Type <code>/</code> for blocks, or Markdown: <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code>, <code>\`\`\`</code>. Select text for the toolbar.</p><div data-checklist data-checked="true"><span data-checklist-box></span><div data-checklist-text>Write the one-pager</div></div><div data-checklist data-checked="false"><span data-checklist-box></span><div data-checklist-text>Ship the gallery</div></div><p></p>`;

export function NotionScene() {
  return (
    <div className="look-notion bg-white px-6 py-12 sm:px-24">
      <div className="mx-auto max-w-[708px]">
        <PageEditor defaultContent={CONTENT} />
      </div>
    </div>
  );
}

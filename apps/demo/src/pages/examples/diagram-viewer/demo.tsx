import { PageEditor } from "@/components/page-editor";

const content = `
  <p>Point at the diagram, then Expand to see it over the page and click to zoom, or Download to save it as an image.</p>
  <pre data-language="mermaid"><code>graph LR
  Idea --> Draft
  Draft --> Review
  Review -->|changes| Draft
  Review --> Published</code></pre>
`;

export function DiagramViewerDemo() {
  return <PageEditor defaultContent={content} aria-label="Diagram viewer demo" className="w-full max-w-xl pl-12" />;
}

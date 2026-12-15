import { PageEditor } from "@/components/page-editor";

const content = `
  <p>A code block in Mermaid draws its diagram. Show the code, the diagram or both from its header.</p>
  <pre data-language="mermaid"><code>graph LR
  Draft --> Review
  Review -->|changes| Draft
  Review --> Published</code></pre>
`;

export function MermaidDemo() {
  return <PageEditor defaultContent={content} aria-label="Mermaid demo" className="w-full max-w-xl pl-12" />;
}

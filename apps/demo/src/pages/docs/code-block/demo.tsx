import { defineCodeBlockView } from "@editor-components/code-block/react";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor } from "@editor-components/react";
import { CodeLanguageMenu } from "@/components/ui/code-language-menu";

const extension = union(
  defineBasicExtension(),
  defineCodeBlockView(),
  // Loaded the first time a block has a language; colored by the --editor-code-* tokens
  defineCodeHighlights({ highlights: () => import("@pierre/highlights"), options: { theme: cssVariablesTheme } }),
);

const content = `
  <p>Type <code>\`\`\`</code> for a block, or pick a language from its header.</p>
  <pre data-language="typescript"><code>function greet(name: string) {
  return \`Hello, \${name}!\`;
}</code></pre>
`;

export function CodeBlockDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Code block demo" className="w-full max-w-xl" />
      <CodeLanguageMenu />
    </Editor.Root>
  );
}

import { defineCodeBlockViews } from "@editor-components/code-block/react";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { pierreLanguage } from "@editor-components/code-highlights/languages";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";
import { CodeHeader, CodeLanguageMenu } from "@/components/ui/code-language-menu";

const extension = union(
  defineBasicExtension(),
  defineCodeBlockViews({ Header: CodeHeader }),
  // Each language loads when a block uses it, the live tokenizer on the first edit; colored by the --editor-code-* tokens
  defineCodeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage: pierreLanguage, options: { theme: cssVariablesTheme } }),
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

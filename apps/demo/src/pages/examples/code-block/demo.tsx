import { codeBlock } from "@editor-components/code-block/react";
import { cssVariablesTheme, codeHighlights } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { CodeHeader, CodeLanguageMenu } from "@/components/ui/code-language-menu";
import { editorText } from "@/components/editor-text";

const extension = union(
  basicSetup(),
  editorText,
  codeBlock.views({ header: CodeHeader }),
  // Each language loads when a block uses it, the live tokenizer on the first edit; colored by the --editor-code-<token> variables
  codeHighlights({ highlighter: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme }),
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

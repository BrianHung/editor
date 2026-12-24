import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { callout } from "@editor-components/extensions/callout";
import { markdownCopy, markdownPaste, markdownOf } from "@editor-components/markdown";
import { math } from "@editor-components/math/react";
import { table } from "@editor-components/table";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { editorText } from "@/components/editor-text";

const extension = union(
  basicSetup(),
  editorText,
  callout(),
  table(),
  math(),
  // Pasting Markdown and copying as Markdown, by each feature's own rules.
  markdownPaste(),
  markdownCopy(),
);

const markdown = `# Release notes

Paste Markdown here, or copy blocks out as Markdown. **Bold**, *italic*, <u>underlined</u> and $E = mc^2$.

- [x] Tables
- [ ] Callouts

:::callout{icon="💡" color="gray"}
Anything Markdown has no syntax for is a container.
:::

| Package | Entry |
| --- | --- |
| table | \`/markdown\` |

\`\`\`ts
markdownOf(view.state).serialize(view.state.doc);
\`\`\`
`;

// The editor's Markdown, from the rules its extension adds: one to read the page in, and to write it out.
const format = markdownOf(createState(extension));
const initial = format.parse(markdown);

export function MarkdownDemo() {
  const [text, setText] = useState(() => format.serialize(initial));
  return (
    <div className="grid w-full max-w-4xl gap-4 md:grid-cols-2">
      <Editor.Root extension={extension} defaultContent={initial} onDocChange={(doc) => setText(format.serialize(doc))}>
        <Editor.Content aria-label="Markdown demo" className="min-h-64 rounded-md border border-border p-4" />
      </Editor.Root>
      <pre role="region" aria-label="Markdown" className="min-h-64 overflow-auto rounded-md bg-muted p-4 font-mono text-[13px] whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  );
}

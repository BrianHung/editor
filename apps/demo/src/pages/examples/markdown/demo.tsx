import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineCallout } from "@editor-components/extensions/callout";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineMarkdownCopy, defineMarkdownPaste, markdownOf } from "@editor-components/markdown";
import { defineMath } from "@editor-components/math";
import { defineMathMarkdown } from "@editor-components/math/markdown";
import { defineMathViews } from "@editor-components/math/react";
import { defineTable } from "@editor-components/table";
import { defineTableMarkdown } from "@editor-components/table/markdown";
import { Editor } from "@editor-components/react";
import { useState } from "react";

const extension = union(
  defineBasicExtension(),
  defineCallout(),
  defineTable(),
  defineMath(),
  defineMathViews(),
  // Each package's Markdown, then pasting Markdown and copying as Markdown.
  defineExtensionsMarkdown(),
  defineCodeBlockMarkdown(),
  defineTableMarkdown(),
  defineMathMarkdown(),
  defineMarkdownPaste(),
  defineMarkdownCopy(),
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

import { Editor, useEditor, useEditorInstance, useEditorState } from "editor-components";
import { type Editor as EditorInstance, Priority, defineKeymap, isMarkActive, union, withPriority } from "@editor-components/core";
import {
  defineBaseKeymap,
  defineBasicExtension,
  defineBlockquote,
  defineBold,
  defineCode,
  defineCodeBlock,
  defineDoc,
  defineHardBreak,
  defineHistory,
  defineItalic,
  defineLink,
  defineList,
  defineParagraph,
  definePlaceholder,
  defineSelectionSync,
  defineStrike,
  defineText,
} from "@editor-components/extensions";
import { useState } from "react";

// A page, as Notion has it: every block, Notion's keys, a placeholder that names the block.
const page = union(
  defineBasicExtension(),
  definePlaceholder({ text: (block) => (block.type === "heading" ? `Heading ${block.attrs.level}` : "Write, or type '/' for commands…") }),
);

// A message box, as Slack has it: the same extensions, fewer of them. No headings, tables or to-dos.
const message = union(
  defineDoc(),
  defineText(),
  defineParagraph(),
  defineList(),
  defineBlockquote(),
  defineCodeBlock(),
  defineHardBreak(),
  defineBold(),
  defineItalic(),
  defineStrike(),
  defineCode(),
  defineLink(),
  defineHistory(),
  defineSelectionSync(),
  defineBaseKeymap(),
  definePlaceholder({ text: "Message #general", strategy: "doc" }),
);

const PAGE = `<h1>Launch plan</h1><p>Type <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code> or <code>\`\`\`</code> at the start of a line.</p><div data-checklist data-checked="true"><span data-checklist-box></span><div data-checklist-text>Write the one-pager</div></div><div data-checklist data-checked="false"><span data-checklist-box></span><div data-checklist-text>Extract the editor</div></div><p></p>`;

type Page = EditorInstance<NonNullable<typeof page._typing>>;

function MarkButton({ mark, label, run }: { mark: string; label: string; run: (e: Page) => boolean }) {
  const editor = useEditorInstance<typeof page>();
  const on = useEditorState((state) => isMarkActive(state, mark));
  return (
    <button type="button" aria-pressed={on} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => run(editor)}>
      {label[0]}
    </button>
  );
}

function Toolbar() {
  return (
    <div role="toolbar" aria-label="Formatting" className="toolbar">
      <MarkButton mark="strong" label="Bold" run={(e) => e.commands.toggleBold()} />
      <MarkButton mark="em" label="Italic" run={(e) => e.commands.toggleItalic()} />
      <MarkButton mark="strike" label="Strikethrough" run={(e) => e.commands.toggleStrike()} />
      <MarkButton mark="code" label="Code" run={(e) => e.commands.toggleCode()} />
    </div>
  );
}

function Composer() {
  const [sent, setSent] = useState<{ id: number; text: string }[]>([]);
  // Enter sends, as in Slack, and Shift+Enter breaks the line (defineHardBreak). Sending is just
  // another extension: a keymap above the others, so a list's Enter never sees the key.
  const [extension] = useState(() =>
    union(
      message,
      withPriority(
        defineKeymap({
          Enter: (state, dispatch) => {
            // Blocks and line breaks both as new lines.
            const text = state.doc.textBetween(0, state.doc.content.size, "\n", "\n");
            if (!text.trim()) return true;
            setSent((s) => [...s, { id: s.length, text }]);
            dispatch?.(state.tr.delete(0, state.doc.content.size));
            return true;
          },
        }),
        Priority.high,
      ),
    ),
  );
  const editor = useEditor({ extension });
  return (
    <section aria-label="Message box" className="composer">
      <ul className="messages">
        {sent.map((m) => (
          <li key={m.id}>{m.text}</li>
        ))}
      </ul>
      <Editor.Root editor={editor}>
        <Editor.Content aria-label="Message #general" />
      </Editor.Root>
    </section>
  );
}

export function App() {
  const editor = useEditor({ extension: page, defaultContent: PAGE });
  return (
    <main>
      <article aria-label="Page" className="page">
        <Editor.Root editor={editor}>
          <Toolbar />
          <Editor.Content aria-label="Page text" />
        </Editor.Root>
      </article>
      <Composer />
    </main>
  );
}

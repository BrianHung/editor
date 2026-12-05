<div align="center">
  <h1>editor-components</h1>
  <p>A rich-text editor for React on <a href="https://prosemirror.net">ProseMirror</a>, where everything is an extension.</p>
</div>

ProseMirror is powerful but raw: a schema, then plugins, then keymaps in the right order, then node
views. Here each feature is one extension that brings its node or mark, its commands, its keys and
its Markdown shortcuts, and you combine them with `union`. The schema is assembled from the
extensions you pass, so a Notion-like page and a Slack-like message box are the same editor with
different sets.

It stays plain ProseMirror: any node, mark or plugin from the wild drops in, and the state and view
are ProseMirror's own. React comes in only for what draws UI, through
[react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror). See
[DESIGN.md](DESIGN.md) for the principles and how this compares with Tiptap, BlockNote and ProseKit.

> In prerelease (`1.0.0-alpha`): the API can change between alphas. The 2021 editor is on `main`.

```bash
npm install editor-components @editor-components/extensions
```

## Usage

```tsx
import { Editor, useEditor } from "editor-components";
import { defineBasicExtension } from "@editor-components/extensions";

const extension = defineBasicExtension();

export function Page() {
  const editor = useEditor({ extension, defaultContent: "<h1>Plan</h1><p>Type '## ' for a heading.</p>" });
  return (
    <Editor.Root editor={editor} onDocChange={(doc) => save(doc.toJSON())}>
      <Editor.Content />
    </Editor.Root>
  );
}
```

Pick extensions instead of the basic set for anything smaller:

```ts
const message = union(
  defineDoc(), defineText(), defineParagraph(),
  defineList(), defineBlockquote(), defineCodeBlock(), defineHardBreak(),
  defineBold(), defineItalic(), defineStrike(), defineCode(), defineLink(),
  defineHistory(), defineBaseKeymap(),
);
```

Commands are typed from the extensions you passed:

```ts
editor.commands.toggleBold();     // ⌘B does the same
editor.can.toggleHeading({ level: 2 });
editor.commands.toggleHeading();  // a type error without defineHeading()
```

A toolbar button reads the state and runs a command:

```tsx
function BoldButton() {
  const editor = useEditorInstance<typeof extension>(); // typed by the extension
  const on = useEditorState((state) => isActive(state, "strong"));
  return <button aria-pressed={on} onClick={() => editor.commands.toggleBold()}>Bold</button>;
}
```

Chain commands into one transaction and one undo step, and read what's active:

```ts
editor.chain().focus().toggleBold().setLink(url).run(); // if one doesn't apply, none do
editor.isActive("heading", { level: 2 });
editor.getJSON(); editor.getHTML(); editor.getText(); editor.setContent("<p>hi</p>");
```

Anything ProseMirror drops in as it is:

```ts
import { nodes, marks } from "prosemirror-schema-basic";
import { tableNodes, tableEditing } from "prosemirror-tables";
import { dropCursor } from "prosemirror-dropcursor";

union(defineNodes(nodes), defineNodes(tableNodes({ tableGroup: "block", cellContent: "block+", cellAttributes: {} })), defineMarks(marks), definePlugin([tableEditing(), dropCursor()]));
```

A component can bring its own extension while it is mounted, as a menu brings its keys:

```tsx
const menuKeys = defineKeymap({ "Mod-k": openLinkPopover });

function LinkPopover() {
  useExtension(menuKeys); // added on mount, removed on unmount; the undo history is kept
  return …;
}
```

## Writing an extension

An extension is a union of facets: `defineNodeSpec`, `defineMarkSpec`, `defineNodeAttr`,
`defineCommands`, `defineKeymap`, `defineInputRule`, `definePlugin` and `defineNodeView`.

```ts
export function defineHighlight() {
  return union(
    defineMarkSpec({ name: "highlight", parseDOM: [{ tag: "mark" }], toDOM: () => ["mark", 0] }),
    defineCommands({ toggleHighlight: () => toggleMark("highlight") }),
    defineKeymap({ "Mod-Shift-h": toggleMark("highlight") }),
    defineInputRule(({ schema }) => markRule(/==([^=]+)==$/, schema.marks.highlight!)),
  );
}
```

`withPriority(extension, Priority.high)` runs an extension's keys and plugins before others, and
puts its nodes first in the schema. Within one priority, extensions run in the order given. Input
rules from every extension share one plugin, so Backspace takes back any shortcut.

## Packages

| Package | Description |
|---|---|
| [`editor-components`](packages/react) | React parts and hooks: `Editor.Root`, `Editor.Content`, `useEditor`, `useEditorState`, `useExtension` |
| [`@editor-components/core`](packages/core) | `createEditor`, `union`, the facets, priorities, `use`, typed commands. ProseMirror only |
| [`@editor-components/extensions`](packages/extensions) | One extension per feature, each its own entry (`/bold`, `/list`, `/table`, …), with Notion's keys |

Node and mark names are ProseMirror's own (`paragraph`, `heading`, `strong`, `em`, `code_block`,
`bullet_list`), so documents and `prosemirror-markdown` carry over.

## What the extensions do

- **Blocks:** paragraph, heading (`# `), bulleted and numbered lists (`- `, `1. `), to-dos (`[] `),
  toggle lists (`> `), quote (`" `, or `> ` without toggles), code block (```` ``` ````),
  divider (`---`), callout and table.
- **Marks:** bold (⌘B, `**`), italic (⌘I, `*` or `_`), underline (⌘U), strike (⌘⇧S, `~~`),
  code (⌘E, `` ` ``) and link. A URL pasted over a selection links it.
- **Keys, as Notion has them:**
  - Enter continues a list or to-do, and Enter on an empty one ends it.
  - Tab nests, indents code and adds a table row, and never moves focus out of the page.
  - Backspace turns a heading into text before it joins it up.
  - ⌘A selects the block, then the page.
  - Keys pressed the moment after a click act where you clicked (`defineSelectionSync`).
- **Menus:** `defineTrigger({ chars: { "/": "slash", "@": "mention" } })` tracks an open menu and its
  query, and routes the arrows and Enter to it. You draw the menu.

## Development

```bash
npm install
npm test            # unit tests, every package
npm run test:e2e    # the demo in Chromium
npm run dev         # the demo
npm run check       # Biome
```

## No lock-in

Documents are ProseMirror JSON, `editor.view` is a plain `EditorView`, and `resolve(extension)`
gives you `{ schema, plugins }` for any ProseMirror setup. Styled components are copied into your
app, as with shadcn. See [DESIGN.md](DESIGN.md).

## License

MIT.

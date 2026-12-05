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

> In prerelease (`1.0.0-alpha`): the API can change between alphas. The 2021 editor is in `main`'s
> history and tagged `archive/v1`.

```bash
npm install @editor-components/react @editor-components/core @editor-components/extensions
```

`prosemirror-model`, `prosemirror-state`, `prosemirror-view` and `prosemirror-tables` are peer dependencies, so your app
and these packages share one copy (two copies break `instanceof` checks between them); npm 7 and
later installs them for you.

## Usage

```tsx
import { Editor } from "@editor-components/react";
import { defineBasicExtension } from "@editor-components/extensions";
import "@editor-components/react/tokens.css";
import "@editor-components/react/content.css";

const extension = defineBasicExtension();

export function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<h1>Plan</h1><p>Type '## ' for a heading.</p>" onDocChange={(doc) => save(doc.toJSON())}>
      <Editor.Content />
    </Editor.Root>
  );
}
```

There is no editor object of ours. `Editor.Root` holds a ProseMirror `EditorState`, and the hooks
hand out ProseMirror's own state and view. `extension` and `defaultContent` are read when the Root
mounts; to change a running editor's plugins, use `useExtension`. A component that calls
`useEditorState(select)` re-renders only when what `select` returns changes (by `Object.is`, or the
`equal` you pass, such as `shallowEqual`), so a toolbar doesn't render on every keystroke. Commands are ProseMirror commands and helpers are plain
functions of a state or a view:

```tsx
import { isActive } from "@editor-components/core";
import { toggleBold } from "@editor-components/extensions";
import { useCommand, useEditorState } from "@editor-components/react";

function BoldButton() {
  const on = useEditorState((state) => isActive(state, "strong"));
  const run = useCommand(); // runs a command on the view, then focuses it
  return <button aria-pressed={on} onClick={() => run(toggleBold())}>Bold</button>;
}
```

Outside React it is the same, with a view you make:

```ts
import { createState, getHTML, isActive, sequence, setContent } from "@editor-components/core";
import { setHeading, setLink, toggleBold } from "@editor-components/extensions";

const view = new EditorView(place, { state: createState(extension, { content: "<p>hi</p>" }) });
toggleBold()(view.state, view.dispatch);                                // ⌘B does the same
toggleBold()(view.state);                                               // can it? (no dispatch)
sequence(toggleBold(), setLink(url))(view.state, view.dispatch);        // one undo step; if one fails, none apply
sequence(setHeading({ level: 2 }), toggleBold())(view.state);           // can both, the second after the first?
isActive(view, "heading", { level: 2 });
setContent("<p>new</p>")(view.state, view.dispatch);                    // undoable
getHTML(view.state.doc);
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

Under the hood that is `state.reconfigure({ plugins: resolve(union(base, menuKeys), state.schema).plugins })`.

## Menus and toolbars

Unstyled parts: behaviour, ARIA and `data-*` state, with no classes.

```tsx
<Editor.Root extension={extension}>
  <Editor.Content />
  <SuggestionMenu.Root kind="slash" items={blocks} onSelect={(item, view) => item.command(view.state, view.dispatch, view)}>
    <SuggestionMenu.Popup>
      {(items) => items.map((item) => <SuggestionMenu.Item key={item.label} item={item}>{item.label}</SuggestionMenu.Item>)}
    </SuggestionMenu.Popup>
  </SuggestionMenu.Root>
  <BubbleMenu>
    <Toolbar.Root>
      <Toolbar.Mark mark="strong">B</Toolbar.Mark>
      <Toolbar.Block node="heading" attrs={{ level: 1 }}>H1</Toolbar.Block>
    </Toolbar.Root>
  </BubbleMenu>
</Editor.Root>
```

- **`SuggestionMenu`** is any menu a typed character opens: Notion's `/`, Slack's `@`, `:` for emoji.
  The arrows, Enter and Tab come to it while focus stays in the text, and the editor gets
  `aria-controls` and `aria-activedescendant`. `useSuggestionMenu` is the same behaviour as a hook.
- **`Toolbar`** follows the WAI-ARIA toolbar pattern, with one tab stop and arrow keys between
  buttons. `Toolbar.Mark`, `Toolbar.Block` and `Toolbar.Button` (any command) show whether they are
  on. Pressing one never takes the selection from the text.
- **`BubbleMenu`** floats over selected text, using Floating UI.

## Styling

Like emoji-components, the look is CSS variables, shipped
as plain CSS you import:

| File | What |
|---|---|
| `@editor-components/react/tokens.css` | Every token with a default, light and dark: `--editor-*` for the text, `--editor-menu-*`, `--editor-toolbar-*`, `--editor-composer-*`, `--editor-send-*` |
| `@editor-components/react/content.css` | The text's typography (headings, lists, to-dos, code, tables, placeholders) from the tokens, in `:where()` so any class of yours wins |
| `@editor-components/react/theme.css` | Tailwind v4 utilities for the tokens: `bg-editor-menu-background`, `rounded-editor-menu`, `shadow-editor-menu` |
| `@editor-components/react/shadcn.css` | The tokens from shadcn/ui's variables (`--popover`, `--accent`, `--radius`), so the editor follows your shadcn theme |

```css
@import "tailwindcss";
@import "@editor-components/react/tokens.css";
@import "@editor-components/react/theme.css";
@import "@editor-components/react/shadcn.css"; /* with shadcn/ui */
@import "@editor-components/react/content.css";
```

A look is a handful of tokens on an ancestor. Notion's, for instance:

```css
.look-notion {
  --editor-foreground: rgb(55 53 47);
  --editor-menu-radius: 10px;
  --editor-menu-shadow: rgb(15 15 15 / 0.05) 0 0 0 1px, rgb(15 15 15 / 0.1) 0 3px 6px, rgb(15 15 15 / 0.2) 0 9px 24px;
  --editor-menu-highlight: rgb(55 53 47 / 0.08);
}
```

## Copy-paste components

Styled with the token utilities, installed with the shadcn CLI and owned by you once they are in
your app:

```bash
npx shadcn@latest add https://cdn.jsdelivr.net/npm/@editor-components/react/r/page-editor.json
```

The components are `page-editor`, `message-composer`, `slash-menu`, `mention-menu` and
`formatting-toolbar`. The gallery (`npm run dev`) shows each in Notion's, Linear's, Slack's,
Claude's and ChatGPT's looks, which are tokens only.

## Writing an extension

An extension is a union of facets: `defineNodes`, `defineMarks`, `defineNodeAttr`,
`defineKeymap`, `defineInputRule`, `definePlugin` and `defineNodeView`. Commands are exported
functions that return a ProseMirror `Command`. Nodes and marks are ProseMirror's own spec maps,
keyed by name, as `new Schema({ nodes })` takes them.

```ts
export const toggleHighlight = () => toggleMark("highlight");

export function defineHighlight() {
  return union(
    defineMarks({ highlight: { parseDOM: [{ tag: "mark" }], toDOM: () => ["mark", 0] } }),
    defineKeymap({ "Mod-Shift-h": toggleHighlight() }),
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
| [`@editor-components/react`](packages/react) | React parts and hooks (`Editor.Root`, `Editor.Content`, `useEditorState`, `useEditorView`, `useCommand`, `useExtension`), menus, toolbars, and the CSS |
| [`@editor-components/core`](packages/core) | `union`, the facets, priorities, `resolve`, `createState`, and helpers over a state or view (`isActive`, `sequence`, `setContent`, `getHTML`). ProseMirror only |
| [`@editor-components/extensions`](packages/extensions) | One extension per feature, each its own entry (`/bold`, `/list`, `/table`, …), with Notion's keys and command creators (`toggleBold()`, `setHeading()`) |

Node and mark names are ProseMirror's own (`paragraph`, `heading`, `strong`, `em`, `code_block`,
`bullet_list`), so documents and `prosemirror-markdown` carry over. Some extensions build on
others' nodes by name: lists, to-dos and toggles make `paragraph`s and `list_item`s, so pair them
with `defineParagraph()` and `defineList()` (the basic set has both).

## What the extensions do

- **Blocks:** paragraph, heading (`# `), bulleted and numbered lists (`- `, `1. `), to-dos (`[] `),
  toggle lists (`> `), quote (`" `, or `> ` without toggles), code block (```` ``` ````),
  divider (`---`), callout and table.
- **Marks:** bold (⌘B, `**`), italic (⌘I, `*` or `_`), underline (⌘U), strike (⌘⇧S, `~~`),
  code (⌘E, `` ` ``) and link. A URL pasted over a selection links it.
- **Keys, as Notion has them:**
  - Enter continues a list or to-do, and Enter on an empty one ends it.
  - Tab nests, indents code (each selected line) and adds a table row, and never moves focus out
    of the page.
  - ⌘Enter ticks a to-do and folds a toggle.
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
npm run verify      # everything: Biome, types, unit tests, the registry up to date, e2e
```

## No lock-in

Documents are ProseMirror JSON, the state and view are ProseMirror's own, commands are
ProseMirror commands, and `resolve(extension)` gives you `{ schema, plugins }` for any ProseMirror
setup. Styled components are copied into your
app, as with shadcn. See [DESIGN.md](DESIGN.md).

## License

MIT.

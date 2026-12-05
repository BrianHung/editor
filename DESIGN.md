# Design

shadcn for ProseMirror, for React: a light core, extensions that are plain TypeScript, unstyled
React parts on [react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror),
and Tailwind components you copy into your project and own.

## Principles

1. **Plain ProseMirror in, plain ProseMirror out.**
   - Any `NodeSpec`, `MarkSpec` or `Plugin` from the wild drops in as it is:
     `defineNodes(nodes)` from prosemirror-schema-basic, `defineNodes(tableNodes(…))`,
     `definePlugin(dropCursor())`, or another editor's whole `schema.spec`.
   - The state and the view are ProseMirror's own. `editor.plugins` and `editor.schema` work in a view
     you make yourself.
   - No wrapper classes, no command chains, and no document model of our own. Node and mark names
     are ProseMirror's (`paragraph`, `strong`, `code_block`), so documents, `prosemirror-markdown` and
     collaboration bindings carry over.
2. **A light core.** It is about 400 lines:
   - `union`, `withPriority` and eight facets: node, mark, node attribute, plugin, keymap, input rule,
     commands and node view.
   - Each facet is one ProseMirror concept, not a new one. If you know ProseMirror, you know the
     core.
3. **One editor, different extensions.** A page, a message box, a comment and an issue's
   description are the same editor with different sets. A message box doesn't have the heading
   extension, so it doesn't get a smaller schema or a second implementation.
4. **TypeScript first, React where it has to be.**
   - Nodes, marks, keys, rules and plugins are plain TypeScript, usable in any ProseMirror editor.
   - React is only for what draws UI: node views, menus, toolbars, handles. It goes through
     react-prosemirror, which renders the document with React itself, so a React node view isn't a
     portal bolted onto ProseMirror's DOM.
5. **Unstyled parts, copied styles.**
   - The React package ships behaviour, ARIA and `data-*` state, with no classes.
   - Looks are Tailwind components in a shadcn registry. You copy them into your app and change them
     freely, as with shadcn/ui.
6. **Notion's keys by default.** These are the keys people's hands already know: Enter continues a
   list or to-do, Tab never leaves the page, Backspace unformats before it joins, ⌘A grows, and keys
   act where you just clicked.

## What we take from ProseKit, and what we don't

We don't depend on ProseKit or copy it. Its model is the best of the three, and these are the parts
that make it good:

- **Extensions are values, made by plain functions.** `defineBold()` returns data. You compose with
  `union` and override with priority, rather than class inheritance (`Bold.extend({...})`) or
  option-merging. They tree-shake, and an app can replace one node by defining the same name higher.
- **Types flow from what you passed.** `editor.commands.toggleHeading()` only exists if the heading
  extension does. Typos are compile errors, not silent no-ops.
- **Extensions can come and go at runtime.** `editor.use(ext)` returns a disposer, and React's
  `useExtension` calls it on mount. A slash menu brings its own trigger and keys and takes them
  away when it unmounts, so menus are composable components rather than editor configuration.
- **Headless primitives, with copy-paste examples on top,** distributed with the shadcn CLI.

What we leave:

- **Framework adapters and web components.** ProseKit's UI layer is Lit web components wrapped for
  five frameworks. We are React-only for UI, so our parts are React and Base UI, the same as
  shadcn's.
- **Flat lists** (one `list` node with a `kind`). They're good, but they aren't ProseMirror's standard
  list schema. We keep `bullet_list`, `ordered_list` and `list_item` for compatibility.

Versus the others:

- **Tiptap:** we don't use its classes (`Node.create`, `addCommands`), `chain().run()`, or the abstraction
  layer between you and ProseMirror. Its collaboration and comments are in paid tiers.
- **BlockNote:** we don't use its own block JSON. It's polished, but you leave ProseMirror to use it, and its
  styled UI is hard to escape.

## Packages

| Package | What | Runs in |
|---|---|---|
| `@brianhung/editor-core` | `createEditor`, `union`, facets, priority, `use`, typed commands, command helpers | any JS, ProseMirror only |
| `@brianhung/editor-extensions` | One extension per feature, each its own entry (`/bold`, `/table`, `/trigger`) | any JS |
| `@brianhung/editor` | `Editor.Root`, `Editor.Content`, `useEditor`, `useEditorState`, `useExtension`, and the headless parts: toolbar, slash and mention menus, block handle, table handle, link popover, code-language menu | React |
| `registry/` | Tailwind components for the shadcn CLI: a Notion-like page, a Slack-like composer, toolbars and menus | your app |
| `examples/automerge` | Syncing an editor with Automerge (`@automerge/prosemirror`) as one more extension | example |

## The docs site

The site is the gallery, like emoji.brianhung.me's:

- Every part is shown in every look, with the code. The looks are Notion, Linear, Slack, Claude and
  ChatGPT, each a set of CSS tokens. We measure each against its product, but don't copy any assets.
- Each page has a live demo, an "Add with shadcn" command, and the extension's keys.

## Coauthor

Coauthor has two editors today:
- The page editor is bound to Automerge, so it needs block ids and the Automerge schema mapping.
- The composer (messages, comments, issue descriptions) stores Markdown strings, so it was built
  later as a separate, lighter schema.

Both run on react-prosemirror, but their keys and rules are duplicated, and fixes land in one only.
With this library, coauthor uses one editor:
- The page is the basic set plus coauthor's own extensions: Automerge sync, block ids, comment
  anchors, the review diff, and the page title.
- The message box is a smaller set plus Markdown in and out.

## Next

1. Headless React parts: toolbar, slash and mention menus (on `defineTrigger` and `useExtension`),
   block handle, table handle, link popover.
2. Code highlighting and Markdown in and out as extensions.
3. The registry and the docs site with the gallery.
4. Coauthor on v2, with `pnpm verify` unchanged as the proof.

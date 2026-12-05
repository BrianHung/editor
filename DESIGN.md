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
2. **A light core.** It is under 800 lines:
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

## No lock-in

Like shadcn, the library gets you started and then gets out of your way. Leaving it should cost an afternoon:

- **Your documents are ProseMirror JSON**, with ProseMirror's own node names. No block format of
  ours is stored anywhere.
- **The editor is ProseMirror.** `editor.view` is a plain `EditorView`, `editor.state` a plain
  `EditorState`, and `resolve(extension)` gives you `{ schema, plugins }`. Hand those to any
  ProseMirror setup and drop our core.
- **The extensions are plain plugins, keymaps and input rules.** Each is a short file you can copy
  out.
- **The styled components are copied into your app,** not imported. Once you have them, you own them.
- **We stay small.** Core, extensions and React parts are about 2,000 lines, so they're quick to
  read and fork.

## Defining nodes and marks

There is one way to do it: `defineNodes({ heading: { … } })`, which takes ProseMirror's own spec map,
the one `new Schema({ nodes })` takes. Compared with the alternatives:

- **Tiptap's `Node.create({ name, addAttributes() { return { level: { parseHTML, renderHTML } } } })`**
  wraps ProseMirror's `attrs`, `parseDOM` and `toDOM` in its own vocabulary. You learn Tiptap's
  names for ProseMirror's ideas, and an existing `NodeSpec` doesn't drop in.
- **ProseKit's `defineNodeSpec({ name: "heading", … })`** is closer, but it puts the name inside the
  spec, so a spec map from elsewhere needs converting. It also adds `topNode: true` where ProseMirror
  uses the name `doc`.
- **Ours** used to have both (`defineNodeSpec` and `defineNodes`). Now there is only the spec map, the
  names are still typed from its keys, and the top node is `doc`, as in ProseMirror. A spec from
  prosemirror-schema-basic, prosemirror-tables or another editor's `schema.spec.nodes` is already
  the input.

The one addition over ProseMirror is `defineNodeAttr`: one extension adding an attribute to another's
node (block ids on every block). ProseMirror has no way to do that short of rebuilding the spec.

## Ergonomics we adopt, and what we leave

We looked at Tiptap, ProseKit, BlockNote and Lexical for developer experience, and took only what
is a few lines over ProseMirror.

| From | Adopted | As |
|---|---|---|
| ProseKit | Extensions as values, `union`, priorities, types from the extensions, extensions added at runtime | `defineX()`, `union`, `withPriority`, `editor.use`, `useExtension` |
| Tiptap | `editor.chain().focus().toggleBold().run()`: one transaction and one undo step | `editor.chain()`: about 30 lines; the commands share one transaction, and if one fails none apply |
| Tiptap | `editor.isActive("heading", { level: 2 })` | `editor.isActive` and `isActive(state, …)` |
| Tiptap, ProseKit | Content in and out | `getJSON`, `getHTML`, `getText`, `setContent` (undoable) |
| Tiptap | `useEditorState` with a selector | `useEditorState(select)` |
| Lexical | Behaviour as React components that register while mounted (`<HistoryPlugin />`) | `useExtension(ext)` in any component: a menu brings its keys |
| BlockNote | Something good out of the box | `defineBasicExtension()` with Notion's keys, and copy-paste components for the rest |

We leave:

- **Tiptap's class API** (`Node.create`, `addCommands`, `addProseMirrorPlugins`, `this.editor`).
  It wraps ProseMirror rather than exposing it. Its collaboration and comments are in paid tiers.
- **Tiptap's `can().chain()`.** Use `editor.can.x()` per command.
- **BlockNote's block JSON and styled UI.** Documents leave ProseMirror's format, and the UI is
  hard to restyle.
- **Lexical's own engine and `editor.update(() => …)`.** We are ProseMirror by choice.
- **ProseKit's web components and framework adapters, and its flat lists.** Our UI is React only.
  We keep ProseMirror's standard list schema (`bullet_list`, `ordered_list`, `list_item`).

## Packages

| Package | What | Runs in |
|---|---|---|
| `@editor-components/core` | `createEditor`, `union`, facets, priority, `use`, typed commands, command helpers | any JS, ProseMirror only |
| `@editor-components/extensions` | One extension per feature, each its own entry (`/bold`, `/table`, `/trigger`) | any JS |
| `editor-components` | `Editor.Root`, `Editor.Content`, `useEditor`, `useEditorState`, `useExtension`, and the headless parts: toolbar, slash and mention menus, block handle, table handle, link popover, code-language menu | React |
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

1. More headless parts: block handle (drag and the `⋮⋮` menu), table handle, link popover.
2. React node views through react-prosemirror's own `nodeViews`, as an extension facet.
3. Code highlighting, and Markdown in and out, as extensions.
4. Deploy the gallery with docs pages; publish to npm once the `@editor-components` scope exists.
5. Coauthor on editor-components. Coauthor now shares one extension list between its page and its
   message boxes (BrianHung/coauthor#63), which maps onto these packages one for one.

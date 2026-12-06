# Design

shadcn for ProseMirror, for React: a light core, extensions that are plain TypeScript, unstyled
React parts on [react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror),
CSS tokens for the style, and components you copy into your project and own.

## Principles

1. **Plain ProseMirror in, plain ProseMirror out.**
   - Any `NodeSpec`, `MarkSpec` or `Plugin` from the wild drops in as it is:
     `defineNodes(nodes)` from prosemirror-schema-basic, `defineNodes(tableNodes(…))`,
     `definePlugin(dropCursor())`, or another editor's whole `schema.spec`.
   - The state and the view are ProseMirror's own, and there is no editor object of ours wrapping
     them. Helpers are functions of a state or a view (`isActive(view, "heading")`), and commands are
     ProseMirror `Command`s, so `toggleBold()(view.state, view.dispatch)` and anything from
     prosemirror-commands mix freely.
   - No wrapper classes, no command chains, and no document model of our own. Node and mark names
     are ProseMirror's (`paragraph`, `strong`, `code_block`), so documents, `prosemirror-markdown` and
     collaboration bindings carry over.
2. **A light core.** It is under 600 lines:
   - `union`, `withPriority` and eight facets: node, mark, node attribute, plugin, keymap, input rule,
     node view and component (a React node view, drawn by react-prosemirror). `resolve` turns them into a schema and plugins; `createState` into an `EditorState`.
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
5. **Unstyled parts, tokens, copied styles.** As emoji-components does it:
   - The React package ships behaviour, ARIA and `data-*` state, with no classes.
   - The style is CSS variables: `tokens.css` sets each with a light and dark default, `content.css`
     styles the text from them with no specificity, `theme.css` makes them Tailwind utilities, and
     `shadcn.css` takes them from a shadcn theme. A style is a dozen tokens.
   - Components are in a shadcn registry, written with the token utilities. You copy them into your
     app and change them freely, as with shadcn/ui.
   - We don't position, dismiss or trap focus ourselves. What floats is a hook with `open` and an
     `anchor` (a node, the selection, the cursor's line), and the registry puts it in Base UI's
     `Popover`, `Menu` or `Combobox`, as shadcn/ui does. Only what is ProseMirror's stays ours: the
     open equation, the trigger's query, focus staying in the text.
6. **Notion's keys by default.** These are the keys people's hands already know: Enter continues a
   list or to-do, Tab never leaves the page, Backspace unformats before it joins, ⌘A grows, and keys
   act where you just clicked.

## No lock-in

Like shadcn, the library gets you started and then gets out of your way. Leaving it should cost an afternoon:

- **Your documents are ProseMirror JSON**, with ProseMirror's own node names. No block format of
  ours is stored anywhere.
- **The editor is ProseMirror.** `useEditorView()` is a plain `EditorView`, `useEditorState()` a
  plain `EditorState`, and `resolve(extension)` gives you `{ schema, plugins }`. Hand those to any
  ProseMirror setup and drop our core.
- **The extensions are plain plugins, keymaps and input rules.** Each is a short file you can copy
  out.
- **The styled components are copied into your app,** not imported. Once you have them, you own them.
- **We stay small.** Core, extensions and React parts are about 3,000 lines, so they're quick to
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
- **Ours** used to have both (`defineNodeSpec` and `defineNodes`). Now there is only the spec map,
  and the top node is `doc`, as in ProseMirror. A spec from
  prosemirror-schema-basic, prosemirror-tables or another editor's `schema.spec.nodes` is already
  the input.

The one addition over ProseMirror is `defineNodeAttr`: one extension adding an attribute to another's
node (block ids on every block). ProseMirror has no way to do that short of rebuilding the spec.

## Ergonomics we adopt, and what we leave

We looked at Tiptap, ProseKit, BlockNote and Lexical for developer experience, and took only what
is a few lines over ProseMirror.

| From | Adopted | As |
|---|---|---|
| ProseKit | Extensions as values, `union`, priorities, extensions added at runtime | `defineX()`, `union`, `withPriority`, `useExtension` |
| Tiptap | `editor.chain().focus().toggleBold().run()`: one transaction and one undo step | `sequence(toggleBold(), setLink(url))`: a command of commands, about 20 lines; if one fails none apply |
| Tiptap | `editor.isActive("heading", { level: 2 })` | `isActive(view, "heading", { level: 2 })`, a function of a view or a state |
| Tiptap, ProseKit | Content in and out | `createState({ content })`, `setContent` (an undoable command), `getHTML(doc)`, `getText(doc)` |
| Tiptap | `useEditorState` with a selector, re-rendering only when the selection's value changes | `useEditorState(select, equal?)` over `useSyncExternalStore` |
| Lexical | Behaviour as React components that register while mounted (`<HistoryPlugin />`) | `useExtension(ext)` in any component: a menu brings its keys |
| BlockNote | Something good out of the box | `defineBasicExtension()` with Notion's keys, and copy-paste components for the rest |

We leave:

- **ProseKit's types from the extensions** (`Editor<typeof extension>` knowing its nodes and
  commands). They cost a type parameter on every extension and helper, and node names are strings
  in ProseMirror anyway; we took them out with the editor object.

- **Tiptap's editor object and class API** (`new Editor`, `Node.create`, `addCommands`,
  `editor.commands.x()`, `this.editor`). It wraps ProseMirror rather than exposing it: a command
  registry and a chain proxy are a second way to call what is already a function. We had an
  `Editor` object with typed `commands` and `chain()` for one alpha, and took it out.
- **Tiptap's `can()`.** A ProseMirror command without `dispatch` already answers that:
  `toggleBold()(view.state)`.
- **BlockNote's block JSON and styled UI.** Documents leave ProseMirror's format, and the UI is
  hard to restyle.
- **Lexical's own engine and `editor.update(() => …)`.** We are ProseMirror by choice.
- **ProseKit's web components and framework adapters, and its flat lists.** Our UI is React only.
  We keep ProseMirror's standard list schema (`bullet_list`, `ordered_list`, `list_item`).

## Packages

| Package | What | Runs in |
|---|---|---|
| `@editor-components/core` | `union`, facets, priority, `resolve`, `createState`, command creators and helpers over a state or view | any JS, ProseMirror only |
| `@editor-components/extensions` | One extension per feature, each its own entry (`/bold`, `/list`, `/trigger`) | any JS |
| `@editor-components/code-block` | Code blocks with a language, VS Code paste; `/react` adds a header with a language menu and Copy. The basic set includes it | any JS, React for `/react` |
| `@editor-components/code-highlights` | Highlighting with `@pierre/highlights`: a live tokenizer per block, sent only the edit, so only the changed lines get new decorations | any JS |
| `@editor-components/table` | Tables, on prosemirror-tables; its own package so only apps with tables install that | any JS |
| `@editor-components/block-selection` | Blocks selected as blocks (`BlockSelection`): Escape, Shift-arrows, ⌘A twice and a box dragged from the margin; `/react` adds `useSelectedBlocks` | any JS, React for `/react` |
| `@editor-components/mermaid` | Mermaid diagrams under code blocks, showing the code, the diagram or both; Mermaid loads with the first diagram | any JS, React for `/react` |
| `@editor-components/math` | Inline and block equations in TeX; `/react` adds KaTeX views and the equation editor | any JS, React for `/react` |
| `@editor-components/react` | `Editor.Root`, `Editor.Content`, `useEditorState`, `useEditorView`, `useCommand`, `useExtension`, the headless parts (toolbar, suggestion menu, `useBubbleMenu`; block handle, link popover next), and `tokens.css`, `content.css`, `theme.css`, `shadcn.css` | React |
| `registry/` | Components for the shadcn CLI, written with the token utilities and Base UI: a Notion-like page, a message box, toolbars and menus | your app |
| `examples/automerge` | Syncing an editor with Automerge (`@automerge/prosemirror`) as one more extension | example |

## The docs

The docs site, editor-components.brianhung.me, is its own repository, github.com/BrianHung/docs.
It pins this one as a submodule and renders what lives here: the packages from source, the
registry's components, an example per component (`apps/demo/src/pages/examples/<id>/`), and the
gallery with its looks. The prose, the props tables and the site's chrome live there.

`apps/demo` keeps what this repository's tests cover. Its pages are bare: the looks (`/`), the
gallery (`/gallery/`) and each example (`/examples/<id>/`), which the end-to-end tests drive.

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

1. More headless parts: block handle (drag and the `⋮⋮` menu), link popover.
2. What a Notion, Linear or Slack surface needs, each a package over plain ProseMirror, with
   coauthor keeping only the Automerge adapter:
   - `block-ids`: a stable id on every block, kept unique through split, paste and duplicate.
   - `comments`: anchors that map through every change, margin threads as headless parts, and
     storage left to the app (coauthor's adapter turns them into CRDT cursors).
   - `review`: the changes between two documents shown block by block, with accept and reject;
     suggested edits on prosemirror-suggest-changes.
   - `page-links` and `mentions`: inline chips with an id, made from the `[[` and `@` triggers.
3. Markdown in and out, on remark-prosemirror. Then emoji (from emoji-components), hashtags,
   text color and highlight, sub- and superscript, alignment, images and embeds, focus mode.
4. `1.0.0-alpha.0` is on npm; the next alpha waits on a review of the code.
5. Coauthor on editor-components. Coauthor now shares one extension list between its page and its
   message boxes (BrianHung/coauthor#63), which maps onto these packages one for one.

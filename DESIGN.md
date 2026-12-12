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
     ProseMirror `Command`s, so `toggleBold(view.state, view.dispatch)` and anything from
     prosemirror-commands mix freely.
   - No wrapper classes, no command chains, and no document model of our own. Node and mark names
     are ProseMirror's (`paragraph`, `strong`, `code_block`), so documents, `prosemirror-markdown` and
     collaboration bindings carry over.
2. **A light core.** It is about 1,500 lines of TypeScript, 7.5 KB minified and gzipped with
   ProseMirror left out:
   - `union`, `withPriority` and ten facets: node, mark, node attribute, block marks, plugin, dispatch
     filter, keymap, input rule, node view and component (a React node view, drawn by
     react-prosemirror). `resolve` turns them into a schema and plugins; `createState` into an
     `EditorState`.
   - A mode (`defineMode`: edit, suggest, comment or view) in a compartment, enforced by one
     `filterTransaction`, as CodeMirror's `readOnly` facet with its transaction filter.
   - Effects (`defineEffect`) and listeners (`transactionListeners`) as CodeMirror has them. An
     effect that holds a position has a `map`, as `StateEffect.define({ map })` does, so it moves
     when its transaction is applied after other changes. Listeners hear what a view applied, which
     the view records where it dispatches (`dispatchTransaction`, `logTransactions`), so a plugin's
     `apply` only computes its value, and a state the view was given any other way is heard of as a
     gap rather than missed.
   - Positions kept across transactions map through `changedMapping(tr)`, which narrows a
     whole-document replace (y-prosemirror's) to one range per place it changed.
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
   - `Editor.Root` keeps the state in a store outside React, set where a transaction is applied and
     never while rendering; the Root, the parts and the node views read it with
     `useSyncExternalStore`, so one render reads one state. A transaction made from the state the
     view last drew (a plugin view dispatching before React draws the one before) is rebased over
     what was applied since, as prosemirror-collab's `rebaseSteps` rebases a peer's: its steps, its
     selection and its effects move. A plugin's own meta is its state for the older document (an
     undo carries the whole history), which can't move, so a transaction carrying one is dropped,
     with a warning in development.
5. **Unstyled parts, tokens, copied styles.** As emoji-components does it:
   - The React package ships behaviour, ARIA and `data-*` state, with no classes.
   - The style is CSS variables: `tokens.css` sets each with a light and dark default, `base.css`
     styles the text from them with no specificity and each package's `styles.css` what it draws,
     `theme.css` makes them Tailwind utilities, and `shadcn.css` takes them from a shadcn theme. A
     style is a dozen tokens. Every rule is in a cascade layer under `editor-components`, so an
     app's own CSS wins without fighting specificity or import order.
   - Components are in a shadcn registry, written with the token utilities. You copy them into your
     app and change them freely, as with shadcn/ui.
   - We don't position, dismiss or trap focus ourselves. What floats is a hook with `open` and an
     `anchor` (a node, the selection, the cursor's line), and the registry puts it in Base UI's
     `Popover`, `Menu` or `Combobox`, as shadcn/ui does. Only what is ProseMirror's stays ours: the
     open equation, the trigger's query, focus staying in the text.
6. **Familiar keys by default.** The basic set uses the keys people already know from block
   editors: Enter continues a list or to-do, Tab never leaves the page, Backspace unformats before it
   joins, ⌘A grows, and keys act where you just clicked.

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
- **We stay small.** Core, extensions and the React package are about 4,500 lines of TypeScript
  (core about 1,500, extensions about 2,200, React about 800), so they're quick to read and fork.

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

## Lists

There are two list models, and a document uses one.

- **Nested**, the default: ProseMirror's own `bullet_list`, `ordered_list` and `list_item`, with
  to-dos and toggle lists of their own. It is the schema most ProseMirror code expects. A to-do
  holds one line, so a pasted to-do with items under it keeps them as the items after it.
- **Flat**: prosemirror-flat-list's `list` node, one item with a kind (bullet, numbered, to-do or
  toggle) that holds any blocks, its nested items included. Any item can nest under any other, a
  to-do can hold its own list, and turning one item into another kind leaves its neighbours alone.
  Its commands are the library's own (`createSplitListCommand`, `createIndentListCommand`).

Pick flat with `defineBasicExtension({ lists: "flat" })`, or add `defineFlatList()` in place of
`defineList()`, `defineChecklist()` and `defineToggleList()`. Both models read and write the same
Markdown and HTML. A style draws both from the same tokens (`--editor-list-indent`,
`--editor-list-bullet-1` to `-6`, `--editor-list-number-1` to `-6`), so a page looks the same in
either.

## Ergonomics we adopt, and what we leave

We looked at Tiptap, ProseKit, BlockNote and Lexical for developer experience, and took only what
is a few lines over ProseMirror.

| From | Adopted | As |
|---|---|---|
| ProseKit | Extensions as values, `union`, priorities, extensions added at runtime | `defineX()`, `union`, `withPriority`, `useExtension` |
| Tiptap | `editor.chain().focus().toggleBold().run()`: one transaction and one undo step | `sequence(toggleBold, setLink(url))`: a command of commands, each run on the real state the one before left, with no stand-in state; if one fails none apply |
| Tiptap | `editor.isActive("heading", { level: 2 })` | `isActive(view, "heading", { level: 2 })`, a function of a view or a state |
| Tiptap, ProseKit | Content in and out | `createState({ content })`, `setContent` (an undoable command), `getHTML(doc)`, `getText(doc)` |
| Tiptap | `useEditorState` with a selector, re-rendering only when the selection's value changes | `useEditorState(select, equal?)` over `useSyncExternalStore` |
| Lexical | Behaviour as React components that register while mounted (`<HistoryPlugin />`) | `useExtension(ext)` in any component: a menu brings its keys |
| BlockNote | Something good out of the box | `defineBasicExtension()` with familiar block-editor keys, and copy-paste components for the rest |

We leave:

- **ProseKit's types from the extensions** (`Editor<typeof extension>` knowing its nodes and
  commands). They cost a type parameter on every extension and helper, and node names are strings
  in ProseMirror anyway; we took them out with the editor object.

- **Tiptap's editor object and class API** (`new Editor`, `Node.create`, `addCommands`,
  `editor.commands.x()`, `this.editor`). It wraps ProseMirror rather than exposing it: a command
  registry and a chain proxy are a second way to call what is already a function. We had an
  `Editor` object with typed `commands` and `chain()` for one alpha, and took it out.
- **Tiptap's `can()`.** A ProseMirror command without `dispatch` already answers that:
  `toggleBold(view.state)`.
- **BlockNote's block JSON and styled UI.** Documents leave ProseMirror's format, and the UI is
  hard to restyle.
- **Lexical's own engine and `editor.update(() => …)`.** We are ProseMirror by choice.
- **ProseKit's web components and framework adapters.** Our UI is React only.

## API conventions

One shape for every package's API, so knowing one package is knowing how to use the next. The full
rules, with examples, are in [API conventions](docs/api-conventions.md).

- **Extensions.** `define<Feature>(options?)` returns an `Extension`. Its options are one object,
  never positional arguments. A map from node names to what draws them is that one object, as
  ProseMirror's `nodeViews` prop is: `defineNodeViews({ table: (node) => new TableView(node) })`,
  `defineNodeComponents({ image: ImageView })`.
- **Commands.** `<verb><Noun>(args)` returns a ProseMirror `Command`: `toggleHeading({ level: 2 })`.
  A command ProseMirror's own packages export keeps its name only with their signature
  (`toggleMark(type, attrs?, options?)`, `wrapIn`, `setBlockType`); used as they ship it, it is theirs
  (`undo`, `findNext`), and one of ours that does something else has another name.
- **Reading state.** A plugin's state, or a value worked out from a state, is `<thing>Of(state)`
  (`findOf`, `modeOf`); a yes or no is `is<Thing>(state)` (`isEditable`); at a position,
  `<thing>At(state, pos)` (`blockIdAt`). A plugin changes its state through effects (`defineEffect`),
  every one of a transaction's read in order (`effectsIn(tr)`); never through `tr.setMeta`.
- **Dry runs.** A command with no `dispatch` only answers, from the state it is given, building no
  state of its own, as prosemirror-commands' do; a test runs every exported command so.
- **Per-editor state.** A plugin factory (`definePlugin(() => …)`) runs once per editor, and
  `resolve(extension, schema, { state })` hands the editor's own plugins back when it is
  reconfigured, as CodeMirror's `Configuration.resolve` reuses the old state's configuration; no
  table keyed by schema shares them between editors. A plugin given as an object is in every editor
  made from the extension, so what changes per editor lives in plugin state or the plugin's
  `view()`, never a module or a closure, and DOM comes from the view's own document.
  `scripts/check-per-view.mjs` flags module-level mutable state that a plugin reads, and the global
  `document` and `window`.
- **React parts.** A part group's `X.Root` takes its hook's result as `value` (and `onValueChange`
  where the value is the app's). Parts read context, never `nodeProps`: a part inside a node view
  reads it with `useNodeProps()`. A hook is `use<Thing>(options?)`, with `Use<Thing>Options` and an
  exported `Use<Thing>` return type.
- **Files.** `src/index.ts` is the root entry, `src/react/` and `src/markdown/` the others; each hook
  is in `src/react/use-<thing>.ts`.
- **Names.** ProseMirror's and CodeMirror's nouns (node, mark, facet, effect, command, keymap,
  decoration), the same word for the same thing in every package, and no synonyms.
- **Types.** No `any`, no `!`, no cast the compiler is told to trust. Where the type system can't say
  what is true (a facet's output in a map of many facets, ProseMirror's private `input`), the
  cast is in one small named helper that says why, listed in `scripts/casts-allowed.json`;
  `npm run verify` fails on any other.

## Packages

The layers, from the bottom up. A package depends only on those below it (features also on other
features, without a cycle); `scripts/check-deps.mjs` holds it. The [README](README.md) lists every package.

| Package | What | Runs in |
|---|---|---|
| `@editor-components/core` | `union`, facets, priority, `resolve`, `createState`, commands and helpers over a state or view; `/binding` has `rebaseTransaction` and `logTransactions`, for a view whose state is kept outside it (`Editor.Root`): a transaction rebase is about a view that lags its state, which a plain `EditorView` never does, so the main entry reads as a state and a view. It stays in core rather than `react` because nothing in it is React's: any binding that keeps state outside the view needs it | any JS, ProseMirror only |
| `@editor-components/markdown` | Markdown in and out, from each package's rules | any JS |
| `@editor-components/react` | `Editor.Root`, `Editor.Content`, `useEditorState`, `useEditorView`, `useCommand`, `useExtension`, anchors for popovers (`VirtualAnchor`), and `tokens.css`, `base.css`, `content.css` (every package's styles), `theme.css`, `shadcn.css` | React |
| `@editor-components/extensions` | One extension per feature, each its own entry (`/bold`, `/list`, `/link`) | any JS |
| Feature packages | One package per feature that needs its own dependencies or UI: `code-block`, `table`, `math`, `media`, `autocomplete`, `toolbar`, `link-popover`, `block-handle` and more. Each has a root entry in plain TypeScript and, where it draws UI, a `/react` entry and a `styles.css` | any JS, React for `/react` |
| `@editor-components/basic` | `defineBasicExtension()`: the extensions with code blocks, in one | any JS |
| `apps/demo/registry` | Components for the shadcn CLI, written with the token utilities and Base UI: a page editor, a message box, toolbars and menus | your app |

## ProseMirror internals we depend on

Everything else uses ProseMirror's public API. These two don't, because nothing public does the job. Each
is in one helper, so an upgrade that changes it breaks in one place:

- **`view.input.lastClick`** (prosemirror-view), in `lastClick` in `core`'s click count. The view
  counts double and triple clicks by time and distance only, so a press soon after a double click
  on the same word, with a click outside the editor between, counts as a triple click and selects
  the paragraph. A press the browser counts as a first click (`detail` 1) starts the view's count
  again.
- **The side the view draws a cursor on** (prosemirror-view's `selectionToDOM`), in `math`'s
  in-place editing. Beside an inline equation and at the near end of its source are one DOM
  position with two sides, and the view always leans into the node before (`domFromPos(pos, -1)`)
  with no way to ask for the other. So the plugin view's `update`, after the view has drawn the
  selection, collapses the DOM selection onto the side the cursor belongs on, only when it isn't
  there already and never while composing (the IME owns the DOM selection then); the view reads
  that back as the same position, so the state doesn't change. ProseMirror's one sanctioned hook,
  a node view's `setSelection`, doesn't reach it: the view calls it only for a selection inside
  that node view, and the cursor just outside an equation is in the paragraph's view, whose
  `selectionToDOM` picks the side. The fix belongs upstream, as a side for a cursor selection
  (prosemirror-view's `domFromPos` already takes one).

## The docs

The docs site, [editor-components.brianhung.me](https://editor-components.brianhung.me), is built
from a separate repository. It renders what lives here: the packages from source, the registry's
components, an example per component (`apps/demo/src/pages/examples/<id>/`), and the gallery with
its styles. You don't need it to contribute: every package's README documents its API, and the demo
app in this repository shows every component.

`apps/demo` keeps what this repository's tests cover. Its pages are bare: the styles (`/`), the
gallery (`/gallery/`) and each example (`/examples/<id>/`), which the end-to-end tests drive.

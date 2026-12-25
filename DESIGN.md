# Design

shadcn for ProseMirror, for React: a light core, extensions that are plain TypeScript, unstyled
React parts on [react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror),
CSS tokens for the style, and components you copy into your project and own.

## Principles

1. **Plain ProseMirror in, plain ProseMirror out.**
   - Any `NodeSpec`, `MarkSpec` or `Plugin` from the wild drops in as it is:
     `nodeSpecs.of(nodes)` from prosemirror-schema-basic, `nodeSpecs.of(tableNodes(…))`,
     `plugins.of(dropCursor())`, or another editor's whole `schema.spec`.
   - The state and the view are ProseMirror's own, and there is no editor object of ours wrapping
     them. Helpers are functions of a state or a view (`isActive(state, "heading")`), and commands are
     ProseMirror `Command`s, so `bold.toggle(view.state, view.dispatch)` and anything from
     prosemirror-commands mix freely.
   - No wrapper classes, no command chains, and no document model of our own. Node and mark names
     are ProseMirror's (`paragraph`, `strong`, `code_block`), so documents, `prosemirror-markdown` and
     collaboration bindings carry over.
2. **A light core.** It is about 1,500 lines of TypeScript, 7.5 KB minified and gzipped with
   ProseMirror left out:
   - arrays of extensions, `Prec` and ten facets: node, mark, node attribute, block marks, plugin, dispatch
     filter, keymap, input rule, node view and component (a React node view, drawn by
     react-prosemirror). `resolveExtension` turns them into a schema and plugins; `createState` into an
     `EditorState`.
   - A mode (`mode`: edit, suggest, comment or view) in a compartment, enforced by one
     `filterTransaction`, as CodeMirror's `readOnly` facet with its transaction filter.
   - Effects (`StateEffect.define`) and listeners (`transactionListener`) as CodeMirror has them. An
     effect that holds a position has a `map`, as `StateEffect.define({ map })` does, so it moves
     when its transaction is applied after other changes. Listeners hear what a view applied, which
     the view records where it dispatches (`dispatchTransaction`, `recordTransactions`), so a plugin's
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
     `theme.css` makes them Tailwind utilities, and the chrome's defaults read shadcn's theme
     variables (`--popover`, `--accent`, `--border`) where the page has them. A style is a dozen
     tokens, and a part's own are plain CSS on its `data-slot` or `data-menu`. Every rule is in a cascade layer under `editor-components`, so an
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
  plain `EditorState`, and `resolveExtension(extension)` gives you `{ schema, plugins }`. Hand those to any
  ProseMirror setup and drop our core.
- **The extensions are plain plugins, keymaps and input rules.** Each is a short file you can copy
  out.
- **The styled components are copied into your app,** not imported. Once you have them, you own them.
- **We stay small.** Core, extensions and the React package are about 4,500 lines of TypeScript
  (core about 1,500, extensions about 2,200, React about 800), so they're quick to read and fork.

## Defining nodes and marks

There is one way to do it: `nodeSpecs.of({ heading: { … } })`, which takes ProseMirror's own spec map,
the one `new Schema({ nodes })` takes. Compared with the alternatives:

- **Tiptap's `Node.create({ name, addAttributes() { return { level: { parseHTML, renderHTML } } } })`**
  wraps ProseMirror's `attrs`, `parseDOM` and `toDOM` in its own vocabulary. You learn Tiptap's
  names for ProseMirror's ideas, and an existing `NodeSpec` doesn't drop in.
- **ProseKit's `defineNodeSpec({ name: "heading", … })`** is closer, but it puts the name inside the
  spec, so a spec map from elsewhere needs converting. It also adds `topNode: true` where ProseMirror
  uses the name `doc`.
- **Ours** used to have both (`defineNodeSpec` and `defineNodes`). Now there is only the spec map
  (`nodeSpecs.of`),
  and the top node is `doc`, as in ProseMirror. A spec from
  prosemirror-schema-basic, prosemirror-tables or another editor's `schema.spec.nodes` is already
  the input.

The one addition over ProseMirror is `nodeAttr.of`: one extension adding an attribute to another's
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

Pick flat with `basicSetup({ lists: "flat" })`, or add `flatList()` in place of
`list()`, `checklist()` and `collapsibleList()`. Both models read and write the same
Markdown and HTML. A style draws both from the same tokens (`--editor-list-indent`, and
the lists' `list-style-type`), so a page looks the same in
either.

## Ergonomics we adopt, and what we leave

We looked at Tiptap, ProseKit, BlockNote and Lexical for developer experience, and took only what
is a few lines over ProseMirror.

| From | Adopted | As |
|---|---|---|
| ProseKit | Extensions as values, arrays of them, priorities, extensions added at runtime | `heading()`, arrays, `Prec`, `useExtension` |
| Tiptap | `editor.chain().focus().toggleBold().run()`: one transaction and one undo step | `Command.sequence(bold.toggle, link.set(url))`: a command of commands, each run on the real state the one before left, with no stand-in state; if one fails none apply |
| Tiptap | `editor.isActive("heading", { level: 2 })` | `isActive(state, "heading", { level: 2 })`, a function of a state |
| Tiptap, ProseKit | Content in and out | `createState({ content })`, `setContent` (an undoable command), `htmlOf(doc)`, `textOf(doc)` |
| Tiptap | `useEditorState` with a selector, re-rendering only when the selection's value changes | `useEditorState(select, equal?)` over `useSyncExternalStore` |
| Lexical | Behaviour as React components that register while mounted (`<HistoryPlugin />`) | `useExtension(ext)` in any component: a menu brings its keys |
| BlockNote | Something good out of the box | `basicSetup()` with familiar block-editor keys, and copy-paste components for the rest |

We leave:

- **ProseKit's types from the extensions** (`Editor<typeof extension>` knowing its nodes and
  commands). They cost a type parameter on every extension and helper, and node names are strings
  in ProseMirror anyway; we took them out with the editor object.

- **Tiptap's editor object and class API** (`new Editor`, `Node.create`, `addCommands`,
  `editor.commands.x()`, `this.editor`). It wraps ProseMirror rather than exposing it: a command
  registry and a chain proxy are a second way to call what is already a function. We had an
  `Editor` object with typed `commands` and `chain()` for one alpha, and took it out.
- **Tiptap's `can()`.** A ProseMirror command without `dispatch` already answers that:
  `bold.toggle(view.state)`.
- **BlockNote's block JSON and styled UI.** Documents leave ProseMirror's format, and the UI is
  hard to restyle.
- **Lexical's own engine and `editor.update(() => …)`.** We are ProseMirror by choice.
- **ProseKit's web components and framework adapters.** Our UI is React only.

## API conventions

One shape for every package's API, so knowing one package is knowing how to use the next. The full
rules, with examples, are in [API conventions](docs/api-conventions.md).

- **Extensions.** A feature, a bare noun (`heading(options?)`), returns an `Extension`. Its options are one object,
  never positional arguments. A map from node names to what draws them is that one object, as
  ProseMirror's `nodeViews` prop is: `nodeViews.of({ table: (node) => new TableView(node) })`,
  `nodeComponents.of({ image: ImageView })`.
- **Commands.** `<verb><Noun>(args)` returns a ProseMirror `Command`: `heading.toggle({ level: 2 })`.
  A command ProseMirror's own packages export keeps its name only with their signature
  (`toggleMark(type, attrs?, options?)`, `wrapIn`, `setBlockType`); used as they ship it, it is theirs
  (`undo`, `findNext`), and one of ours that does something else has another name.
- **Reading state.** A plugin's state, or a value worked out from a state, is `<thing>Of(state)`
  (`findOf`, `modeOf`); a yes or no is `is<Thing>(state)` (`mode.isEditable`); at a position,
  `<thing>At(state, pos)` (`blockIds.at`). A plugin changes its state through effects (`StateEffect.define`),
  every one of a transaction's read in order (`effectsIn(tr)`), and last-wins (`effectOf`) only for a
  kind declared `{ set: true }`; never through `tr.setMeta`.
- **Dry runs.** A command with no `dispatch` only answers, from the state it is given, building no
  state of its own, as prosemirror-commands' do; a test runs every exported command so.
- **Per-editor state.** A plugin factory (`plugins.of(() => …)`) runs once per editor, and
  `resolveExtension(extension, { schema, state })` hands the editor's own plugins back when it is
  reconfigured, as CodeMirror's `Configuration.resolve` reads the old state's configuration and
  builds a new one, leaving the old as it was; no table keyed by schema shares them between editors. A plugin given as an object is in every editor
  made from the extension, so what changes per editor lives in plugin state or the plugin's view,
  never a module or a closure. A plugin view that a command, a listener or a hook reaches is a
  `ViewPlugin`, and `plugin.get(view)` reaches it, as CodeMirror's `view.plugin(p)` does.
  A map keyed by a state (a cache of what it works out) or by a window (a drag over the page) is not
  an editor's, and is allowed. DOM comes from the view's own document, and a node is told by
  `nodeType` (core's `isDOMElement`, `isDOMNode`), as prosemirror-view does, since `instanceof Element` is
  false for one of another window. `scripts/check-per-view.mjs` flags module-level mutable state
  that a plugin reads, a map or set keyed by an `EditorView` anywhere, the global `document` and
  `window`, `instanceof` a DOM constructor, and `new` one from the globals.
- **React parts.** A part group's `X.Root` takes its hook's result as `value` (and `onValueChange`
  where the value is the app's). Parts read context, never `nodeProps`: a part inside a node view
  reads it with `useNodeView()`. A hook is `use<Thing>(options?)`, with `Use<Thing>Options` and an
  exported `Use<Thing>` return type.
- **Files.** `src/index.ts` is the root entry, `src/react/` and `src/markdown/` the others; each hook
  is in `src/react/use-<thing>.ts`.
- **Names.** ProseMirror's and CodeMirror's nouns (node, mark, facet, effect, command, keymap,
  decoration), the same word for the same thing in every package, and no synonyms.
- **Types.** No `any`, no `!`, no cast the compiler is told to trust. Where the type system can't say
  what is true (a facet's output in a map of many facets, ProseMirror's private `input`), the
  cast is in one small named helper that says why, listed in `scripts/casts-allowed.json`;
  `npm run verify` fails on any other.

## Why the code does what it does

Doc comments say what a thing is, in a sentence or two, as ProseMirror's and CodeMirror's do. The
reasons live here.

- **Transaction listeners.** A view isn't always shown each state in turn: React draws the newest of
  several dispatched in one task. So the view records each dispatch where it applies it, in its
  `dispatchTransaction` (core's, `Editor.Root`'s, or `recordTransactions` in your own), and tells its
  listeners of each, in order, once it draws. A state given to the view any other way, or more
  dispatches before a draw than the log keeps, is heard of as a `gap`. A listener hears only what
  its own view applies: another peer's effects don't travel with its edit. Dispatching from a
  listener what could be part of the transaction itself makes a second transaction, which the
  listener hears too.
- **Plugin views.** ProseMirror gives a command or a hook no way to reach a plugin's view, so
  core's `ViewPlugin` keeps each editor's instance and `pluginViewOf` finds it, one mechanism in
  place of a map per package. prosemirror-view destroys and remakes every plugin view when an
  editor's plugins change; a `ViewPlugin` keeps its instance through that, as CodeMirror keeps a
  plugin whose spec stays, and shows it the state it missed. The instance lives while the editor has
  the plugin, in its state's plugins or the view's own: one asked for first is made then, since a
  React part's layout effect runs before `Editor.Root` mounts the plugin views. The view's own
  `destroy` can't tell a reconfigure from the editor going (prosemirror-view destroys every plugin
  view in both, and remakes them in the first only), so `destroy` is asynchronous: the instance is
  destroyed a microtask later, once no plugin view holds it. Once it went with its editor,
  `pluginViewOf` answers null, as CodeMirror's `view.plugin(p)` does after `destroy()`, until the
  editor makes the plugin's view again. `isDestroyed` alone decides nothing: react-prosemirror's view
  says it is destroyed before it mounts, and between a StrictMode unmount and the remount that
  reuses it. A `ViewPlugin` isn't an extension, as CodeMirror's is: its `view` goes in a
  ProseMirror `Plugin`, which holds the rest of what the plugin does. A held key is never pressed again: a synthetic `KeyboardEvent` would be the
  page's, not the editor's window's, and CodeMirror never replays one either, so autocomplete holds
  Enter or Tab only on a list that waits for a source, then picks or dismisses it.
- **Rebasing.** `rebaseTransaction` maps a transaction made from a document the editor has moved
  past over the transactions applied since, as prosemirror-collab's `rebaseSteps` maps a peer's
  unconfirmed steps. A step whose place is gone is left out; the selection and effects move with
  the steps. A transaction carrying a plugin's own meta isn't rebased: that meta is the plugin's
  state for the older document (undo carries the whole history), and a copy would put it back over
  what was applied since.
- **Sequences.** `sequence` gives each command a real state, made with `state.apply` from what the
  ones before it dispatched, so each dispatches as it would alone. Asked without `dispatch`, each is
  asked of the state as it is, as `chainCommands` passes `dispatch` through: a command that applies
  only after the one before it has run says no then, so write that pair against one transaction.
- **Modes.** The modes are a shared document's access levels. One `filterTransaction` enforces
  them, whatever dispatched the change: a key, a paste, a drop, a menu, a command run from code.
  Every mode lets through another peer's edit, so the documents never part, and a change marked
  with `mode.allowDocChange`: the app's own (loading a newer version, an upload putting its address in),
  which a suggest mode makes as it is. `"suggest"` lets through what leaves the document alone, a
  change marked `mode.allowDocChange` (a package that records suggestions records each local change as
  it applies and marks what it wrote), and what plugins append to those. `"comment"` and `"view"` let through what
  leaves the document and the stored marks alone. A read-only mode isn't editable and says so to
  assistive technology; it can still take focus, so its text can be selected and copied.
  The modes stay in core, a closed union, on purpose. They are the access levels a shared document
  has (edit, suggest, comment, view, as Google Docs and Notion have them), not one package's policy:
  every package that edits asks `mode.isEditable`, `Editor.Root` takes a `mode` while depending on core
  alone, and the filter that enforces them knows only one marker (`mode.allowDocChange`),
  not how review records a suggestion. `"comment"` behaves as `"view"` in core; it differs in what
  the app shows and in which features (comments) work. A fifth mode is a breaking change, made
  knowingly, since an exhaustive `switch` over `EditorMode` stops compiling.
- **Facets have no derived inputs.** A facet's inputs are values (`of`), so its value is known
  for a configuration, while plugins are made (`ctx.facet`) and in every state (`facet.get(state)`).
  Core once had a `derive(state => value)` that noted what it read through a `Proxy` over the
  state; nothing used it, and it relied on prosemirror-state keeping plugin states as its own
  fields. What changes with the state is a plugin's state. If a facet needs a value worked out from
  each state, it gets CodeMirror's `compute(deps, get)`, whose dependencies are said rather than
  guessed; adding it doesn't break anything.
- **Nothing is view-only.** Every judgement and rewrite of a transaction runs in `state.apply`, so a
  bare `EditorState` (a test, a server) ends where a view does. ProseMirror's `filterTransaction`
  refuses and never changes; a `correction` adds steps; recording an edit as a suggestion replaces
  it, which ProseMirror's `state.apply` can't do, so the mode's guard judges the edit as it will be
  recorded and an appended transaction turns it into the record. A view's dispatch runs the same
  rewrites and corrections first (`correctTransaction`, in `@editor-components/core/binding`) and
  applies the result in place of the edit, so positions inside a suggested deletion map exactly.
  `test/state-apply.test.ts` holds the two to one document, in the suggest mode and through a binding.
- **Remote transactions.** A plugin that writes in `appendTransaction` (an id, a normalized
  attribute) skips another peer's edits (`isRemoteTransaction`): the peer that made the edit
  already wrote what it needed, and writing it again would make every peer write it differently.
  `addToHistory: false` doesn't tell them apart, since local edits kept out of undo carry it too.
  A binding is recognised by its own plugin key through `remoteTransaction`, never its name, so
  core depends on no binding.
- **Click counts.** prosemirror-view counts clicks itself, by time and distance only, so a press
  soon after a double click on the same word counts as its third even when a click outside the
  editor (on a toolbar's button) came between. Since 1.43, which selects as the button goes down,
  that press would select the paragraph. `clickCount` resets the view's count, through its internal
  `input.lastClick`, when the browser's `detail` says the press is a first click.
- **Named commands.** Keys bind to the command, not to a handler, so a key, a toolbar button and a
  mobile return key run the same handlers, and moving the command to other keys is
  `command.keys(keys)`. A handler is asked without `dispatch` whenever something wants to know
  whether the command applies (a button enabling itself), so it acts only when given `dispatch`. A
  key handler is for what a key means besides the command, as Enter in a list starts an item where
  it would send: `composer.send.keyHandlers.of(list.continueItem)`, while the Send button still sends. The
  command's keys are bound at `Prec.low`, so a key bound anywhere else wins; `Command.keysOf` reports
  the defaults or a `keys`', for a hint or `aria-keyshortcuts`.
- **Narrowed mappings.** A binding that rewrites the document rather than stepping through it
  (y-prosemirror, on each change another peer makes) replaces it whole, so its own map sends every
  position to an end of the document. `changedMapping` narrows such a step to where the documents
  differ, by `diffMap`: the binding keeps each node it didn't change as the same object, so the
  children two documents share are matched by identity, and only the runs between them are diffed,
  a run of one node of the same markup on each side by its content and any other by
  `findDiffStart` and `findDiffEnd`. Changes far apart in one replace are ranges of their own, and
  what lies between stays put. `changedRanges` counts a node whose attributes or node marks changed
  as written whole, and the text a mark was added to or taken from.
- **Markdown on the clipboard.** Paste reads only plain text as Markdown: a page's HTML is pasted
  as it is, and so is text pasted as plain text (⌘⇧V), into code, or into an editor without
  Markdown rules. Copy is opt-in: it writes the clipboard's plain text as Markdown, so a copy pastes
  into a Markdown file, a chat or a model with its formatting, and leaves the HTML alone.
- **Unknown Markdown.** What no rule reads is kept as text, not dropped: an unknown element's
  content, a block of HTML as a code block, inline source with its delimiters. Inline content where
  a block must be goes in a paragraph.
- **Containers.** Markdown writes a block GitHub has no syntax for as a container, the generic
  directive syntax (`:::name{attrs}`, the body, `:::`) that remark-directive and markdown-it's
  container plugins read. Its fence has more colons than any run of colons in its text and any
  container's fence inside it, so containers nest. That is known from the node before anything is
  written, as prosemirror-markdown sizes a code fence from `node.textContent`, because each rule
  says which of its nodes it writes as containers (`containers`); `Markdown` hands that to
  `writeContainer` in the serializer's options, which prosemirror-markdown passes to writers as they
  are. The options are the only thing a writer, `(state, node, parent, index)`, is handed besides
  the node, so they stay the channel: a table kept by the module or the state is the same channel
  hidden, and sizing the fence from the body once it is written would mean rewriting `state.out`
  under an enclosing list's or quote's prefixes. The body is written in place, on the one state.
  prosemirror-markdown's state has no public way to close a block without a blank line (`closed`
  and `flushClose` are internal), so a closing fence after a block body follows one, as Docusaurus
  writes its admonitions; both forms read the same.
- **Markdown's line breaks.** prosemirror-markdown's own writer for a hard break calls `write`,
  which in 1.14 puts the blank line closing the block before into the paragraph, and a quote's `>`
  twice. Ours writes it as `text(…, false)`, as the text node's writer does, and leaves out breaks
  at the end of a paragraph. A table's cell is one line, so a break there is `<br>`.
- **Markdown's lists.** A nested list is tight or loose by its `tight` attribute, read from the
  Markdown as prosemirror-markdown's schema reads it. A flat list's run is written a line per item
  when every item is one line with only tight items under it; otherwise each item is a block,
  indented by `wrapBlock`, with a blank line between items. A to-do read from Markdown leaves its
  list, and what was nested under it follows it, since a to-do holds only its line.
- **Embeds.** An embed stores only its link and its box; what the frame loads, and under which
  sandbox, is what a provider makes of the link each time it is drawn, in the editor and in saved
  HTML. The package names no site: the app passes its providers. A frame never gets
  `allow-top-navigation`, `allow-modals` or `allow-downloads`, and never `allow-same-origin` on the
  page's own origin, where with `allow-scripts` it could lift its sandbox. Only the peer that puts
  a bookmark in looks it up; the others get its card with the edit, and a bookmark with no title
  that nobody is looking up shows its link.
- **Completions.** The state only says which sources are to be asked; asking them (user code, a
  fetch) is an effect, so the view does it, as CodeMirror's completion plugin does, and a state
  applied and thrown away asks nothing. The view never dispatches while it updates, since a host may
  be rendering that dispatch (react-prosemirror updates plugin views in a layout effect): it asks in
  a microtask, before the browser paints, so a source that answers at once shows in the frame of the
  key that opened the list. An answer to a request the state has since dropped is ignored. With
  `ownKeys`, the plugin leaves the list's keys to it and keeps them from the editor's other bindings,
  so Enter neither sends nor splits a block; Escape and closing stay with the plugin. The `:` source
  offers nothing for an emoticon (`:)`), so the keys after one reach the editor.
- **Block handle.** Nothing is written while a button is down: a state written in the middle of a
  click or a drag of the text would put the selection back where it was before the press. A press
  ends at mouseup, or at the first move with no button down, since a block's drag ends without a
  mouseup. The pointer moving between the text, the handle and its popups keeps the handle; leaving
  for anywhere else with no button down hides it. Opening the menu selects the block, and ⌘/ opens it
  from the text, so a keyboard reaches every action the handle has.
- **Input over selected blocks.** A view's own plugins (react-prosemirror's, which handles every
  `beforeinput` itself and deletes the selection when a composition starts) hear an event before the
  state's, so block selection listens for `compositionstart` and `beforeinput` in the capture phase.
  Safari starts a composition before its keydown, and Android's keydown says 229 for every key, so
  these are the only warning there.
- **Character limits.** A change that doesn't add to a count over its limit goes through, so a
  document loaded over it can be edited down. Another peer's change goes through, as refusing it
  would part this copy from everyone else's, and so does an IME's composition, as refusing it would
  break the composition; the next change can only shorten one that ended past the limit.
- **Carets.** A caret is `aria-hidden`, so a screen reader neither reads the name as text nor
  announces moves. Drawing a caret only reads its person's activity: someone is first seen where the
  plugins hear of them. An adapter's activity follows one awareness, shared by the editors on it, and
  its timers stop when the last of them lets go. A column's resize handle is for a pointer and hidden
  from screen readers, as columns' widths are layout.
- **Send rules.** A `refuseSend` rule is a question, asked whenever something wants to know whether
  the box can send (a Send button drawing itself disabled), so it has no effects; the box tells
  `onRefused` once, when a send is refused. It is not a `composer.send` handler, as a handler is a
  command, asked without `dispatch`. The box's keys are bound at high priority, below a menu's, so an
  open `@` menu takes Enter and Escape first.
- **Embed shields.** While an embed isn't selected, or a block is being dragged, a shield over its
  frame takes the pointer, so a click selects the block and a drop lands in the editor.
- **Trailing paragraph.** The paragraph is part of the edit that made the last block something else,
  so undoing that edit removes it too. Editing inside a last block already there adds nothing, and
  neither does another peer's edit, whose own paragraph arrives with it, so two people editing the
  end of a document at once don't each add one.
- **Safe URLs.** A scheme is read as a browser reads it: browsers drop tabs and newlines anywhere in
  a URL, and spaces and control characters at its ends, so `java\tscript:` is `javascript:`. Every
  URL the packages write into the DOM passes `link.isSafeURL` first.
- **Invisible characters.** A space each is an element, so past about 10,000 positions they are drawn
  only on screen and a screen either side, following scrolls; a transaction maps the rest and redraws
  only the blocks it wrote there.
- **Math source.** An equation's TeX source is its node's text, so typing, undo and collaboration
  work on characters: two people editing one equation merge rather than overwrite. Inline math is
  `code`, which keeps other input rules out of the source, and an `atom`, one unit to the cursor and
  to Backspace. Its field edits the document, so the equation previews each change, another
  person's edit shows in it, and ⌘Z undoes in the editor's history.
- **Uploads.** A block keeps an upload's id and file name in its attributes, written only by the
  uploading peer, so every peer sees an upload rather than an empty block, and a failed one keeps
  its id for Retry. Whether it is still going lives in the uploader's presence
  (`uploadPresence.of(presence)`), which ends with the uploader, so nothing writes to the document while it
  runs. Without presence, a block marked as uploading that this editor isn't uploading (left by a page
  closed mid-upload) shows "Upload didn't finish".
- **Static documents.** `Editor.Static` draws in react-prosemirror's static mode, so it renders on a
  server and costs a React tree, not a view with its observers, per document: one per message in a
  list of hundreds.
- **Command effects.** A command that follows a prop runs in react-prosemirror's `useEditorEffect`,
  just after React's commit, on a view still mounted and before a key can reach it: a dispatch from
  a layout effect would flush React in the middle of its commit.
- **The textbox.** The editable text is `role="textbox"` with `aria-multiline`, so a menu can point
  `aria-activedescendant` at an option while focus stays in the text.
- **Block diffs.** Blocks without an `id` are matched by a sequence diff, and a removed and an added
  one in the same place pair as `changed` when they are of one type and share a word, or one is
  empty. A block moved elsewhere shows as deleted and inserted. Suggestions are marks stored in the
  document, so every peer sees them and another peer's edits arrive as they were made.
- **Tables.** A table's scroll area clips sideways, so CSS's `position: sticky` can't keep its header
  row at the top; the view moves the row instead, by `--editor-table-header-offset`, with
  `data-stuck` while it is moved. A table's keys and cell selection run at high priority, so Tab in a
  cell moves between cells before a list's or a code block's Tab sees it. Controls on a table wider
  than its scroll area sit on the part in view, as if they scrolled with it; the bar or corner being
  dragged keeps its place on the edge as the table grows, so the drag keeps the part it holds.
- **Bubble menu.** It shows in the `"comment"` mode, where a toolbar offers only what doesn't edit,
  and never in `"view"`. Its popover takes `popupProps`, so focus moving into it doesn't count as
  leaving the text.

## Packages

The layers, from the bottom up. A package depends only on those below it (features also on other
features, without a cycle); `scripts/check-deps.mjs` holds it. The [README](README.md) lists every package.

| Package | What | Runs in |
|---|---|---|
| `@editor-components/core` | facets, arrays of extensions, priority, `resolveExtension`, `createState`, commands and helpers over a state or view; `/binding` has `rebaseTransaction` and `recordTransactions`, for a view whose state is kept outside it (`Editor.Root`): a transaction rebase is about a view that lags its state, which a plain `EditorView` never does, so the main entry reads as a state and a view. It stays in core rather than `react` because nothing in it is React's: any binding that keeps state outside the view needs it | any JS, ProseMirror only |
| `@editor-components/markdown` | Markdown in and out, from each package's rules | any JS |
| `@editor-components/react` | `Editor.Root`, `Editor.Content`, `useEditorState`, `useEditorView`, `useCommand`, `useExtension`, anchors for popovers (`VirtualAnchor`), and `tokens.css`, `base.css`, `content.css` (every package's styles), `theme.css` | React |
| `@editor-components/extensions` | One extension per feature, each its own entry (`/bold`, `/list`, `/link`) | any JS |
| Feature packages | One package per feature that needs its own dependencies or UI: `code-block`, `table`, `math`, `media`, `autocomplete`, `toolbar`, `link-popover`, `block-handle` and more. Each has a root entry in plain TypeScript and, where it draws UI, a `/react` entry and a `styles.css` | any JS, React for `/react` |
| `@editor-components/basic` | `basicSetup()`: the extensions with code blocks, in one | any JS |
| `apps/demo/registry` | Components for the shadcn CLI, written with the token utilities and Base UI: a page editor, a message box, toolbars and menus | your app |

## Core API

`@editor-components/core`'s public API is frozen. `packages/core/test/api.test.ts` builds its
declarations and compares every name and signature, comments left out, with
`packages/core/test/__snapshots__/api.d.ts.snap`, so any change to them fails CI. Members marked
`@internal` are left out of the declarations (`stripInternal`), and so out of the API.

To change it, on purpose:

1. Add a changeset for `@editor-components/core` with a `Breaking:` line for each name removed,
   renamed or retyped (an added name says what it adds).
2. Update the snapshot: `npx vitest run -u test/api.test.ts` in `packages/core`, and commit it with
   the change, so the diff shows the API's.

The freeze holds for v3's pre-releases (the `-gh.N` builds), so the packages above core and the apps
built on them stop chasing it. It isn't a 1.0 promise: that comes with the first public release.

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

### Reported upstream

Each workaround below says so where it is, and goes when its library fixes it:

- prosemirror-view: a press with `detail` 1 should start the click count again (`core`'s
  `clickCount`, above). Reported upstream: pending.
- prosemirror-view: a side for a cursor selection (`math`'s in-place editing, above). Reported
  upstream: pending.
- prosemirror-tables: `addColumn` maps its positions through every step of the transaction, where
  `removeColumn` maps only through its own (`mapStart`), so two in one transaction throw or land
  out of place. `table`'s `resizeTransaction` adds its columns first, each against the table as
  the transaction found it, so the mapping puts each after the one before. Reported upstream: pending.

## The docs

The docs site, [editor-components.brianhung.me](https://editor-components.brianhung.me), is
`apps/site`. It renders what lives here: the packages from source, the registry's components, an
example per component (`apps/demo/src/pages/examples/<id>/`) on that component's page under
`/docs/`, and the gallery with its styles at `/gallery/`. You don't need it to contribute: every
package's README documents its API, and the demo app in this repository shows every component.

`apps/demo` keeps what this repository's tests cover. Its pages are bare: the styles (`/`), the
gallery (`/gallery/`) and each example (`/examples/<id>/`), which the end-to-end tests drive. Its
build is a preview at [editor-components.brianhung.workers.dev](https://editor-components.brianhung.workers.dev)
(`apps/demo/wrangler.jsonc`); the docs site has no `/examples/` pages.

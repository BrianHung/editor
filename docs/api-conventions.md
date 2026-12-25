# API conventions

How the `@editor-components/*` packages name and shape their public API. New API follows these
rules, and a change that breaks one needs a reason in its pull request. They describe what the
packages already do.

What things are called (features as bare nouns, `Facet.define`, `nodeSpecs.of`, commands, effects,
hooks, tokens) is in [naming.md](./naming.md), which wins where the two disagree. Its rename table
lists every `define*` and its new name. [rubric.md](./rubric.md) is how audits score the code
against both notes.

## Entries

- A package's root entry is plain TypeScript over ProseMirror: nodes, marks, plugins, commands and
  helpers. It never imports React.
- A `/react` entry, where there is one, adds React node views, hooks and headless parts. It imports
  its own root entry by package name (`@editor-components/table`, not `../index`), so the root
  entry's plugin keys exist once. Biome enforces this.
- A `/markdown` entry, where there is one, adds the package's Markdown rules for
  `@editor-components/markdown`: `define<Feature>Markdown()`, through the `markdownRule` facet, so
  the root entry never loads markdown-it. Like `/react`, it imports its root entry by package name.
- `@editor-components/extensions` has one entry per feature (`/bold`, `/list`), so importing one
  feature doesn't bring in the others.
- An internal helper that nothing outside its package uses isn't exported.
- **`#internal`** is how a package's own `/react` or `/markdown` entry reaches a helper of its root
  entry that isn't API (emoji's `emojiCompletionsEnabled`, page's `DEFAULT_PAGE_ATTRS`). The package
  lists the helpers in `src/internal.ts` and maps it in package.json's
  [`imports`](https://nodejs.org/api/packages.html#subpath-imports), beside `exports`:

  ```json
  "imports": {
    "#internal": {
      "@editor-components/source": "./src/internal.ts",
      "types": "./dist/internal.d.ts",
      "default": "./dist/internal.js"
    }
  }
  ```

  The entry imports it as `import { DEFAULT_PAGE_ATTRS } from "#internal"`. Node and every bundler
  resolve `#` imports only inside the package that declares them, so no app can import it, and
  `count:exports` doesn't count it. tsup builds `src/internal.ts` in the same build as the root
  entry, with `splitting`, so what both use (a plugin key) is one shared chunk, and the other entries
  list `#internal` in `external`. A relative import (`../options`) would bundle a second copy of the
  module into the entry, with a second plugin key, which is why Biome refuses one in `src/react`.
  Tests import `#internal` too.
- An entry is a folder with an `index.ts`: `src/react/`, `src/markdown/`. All of a package's
  Markdown rules are in `src/markdown/` (in `@editor-components/extensions`, a file per feature
  there: `src/markdown/bold.ts`).
- A hook is in `src/react/use-<name>.ts`, alone or with its family (`use-media.ts` has `useMediaToolbar` and `useMediaPicker`). Views and parts files hold components.
- **`styles.css`**: a package that draws something ships its CSS as `src/styles.css`, exported as
  `./styles.css`, listed in `files` and marked in `sideEffects` (`["**/*.css"]`). Its rules select
  `data-node` and `data-slot` (below) inside `:where()`, read `--editor-*` tokens (a color is a
  token's value or a `var()` fallback, never written in a rule), and sit in the package's layer,
  `@layer editor-components.<package> { … }`. The file opens with the layers' order from
  `scripts/css.mjs`. The text's own styles are `@editor-components/react/base.css`, and
  `content.css` is every part in one file, written by `npm run build:css`. `npm run check` fails on
  a rule outside its layer, a hard-coded color or a stale `content.css` (`scripts/check-css.mjs`),
  and `check:exports` and `check:pack` on a stylesheet that isn't exported or isn't layered.

## Extensions: `define*`

> The `define<Feature>` names below are being renamed to bare nouns (`heading()`, `keymap.of`);
> see [naming.md](./naming.md).

An extension is a value made by a function named `define<Feature>`:

```ts fragment
heading({ levels: 4 });
codeBlock();
```

- It takes one optional options object, typed `<Feature>Options` and destructured with defaults:
  `blockIds({ types, generateId }: BlockIdsOptions = {})`.
- It returns an `Extension`, an opaque value. Combine extensions with `union`, and set their order
  with `Prec` (`Prec.high(extension)`), as CodeMirror's. A part it may leave out is `union()` in its
  place, never an array spread.
- Never positional arguments. Where what it defines is keyed by node or mark name, the one argument
  is that map, as ProseMirror's own `nodeViews` prop is: `nodeSpecs.of({ … })`,
  `nodeViews.of({ table: (node) => new TableView(node) })`, `nodeComponents.of({ image: ImageView })`.
  A name given at a higher precedence replaces the one below it; two values for a name at one
  precedence throw (`core/duplicate-name`).
- A feature that draws nodes in React has a feature of the same name in its `/react` entry: the root
  feature plus its views (`import { math } from "@editor-components/math/react"`). The root entry
  never imports React. Its Markdown rules are part of the feature too (`heading.markdown`), plain
  data that never loads markdown-it.
- An extension that has state an app reads exports functions of a state for it, never a mutable
  object.
- What an app changes while the editor runs (a placeholder, a limit, a data store) is a facet
  value the extension holds in a compartment (`Compartment.define`), read with `facet.get(state)`, never a "configure" command over plugin state. `compartment.reconfigure(extension)` is
  the one way to change it: an effect added to any transaction, as CodeMirror's
  `compartment.reconfigure` (`useCompartment` in React). Facet values change as the
  transaction applies; plugins, keys and views once the view's dispatch settles the state
  (core's `dispatchTransaction` and `Editor.Root` do; a view whose state you keep calls `settle`
  from `@editor-components/core/binding`).
- A plugin view reads such a facet in `update`, not only in its constructor: a reconfigure that
  changes only facet values keeps the plugin view, so a value it read once (a presence, a callback)
  would stay the old one. When the value changes, the view lets go of the old one and takes up the
  new.
- **Construction options are never plugin state.** A reconfigure keeps a plugin's state by its key,
  so an option kept there (`math({ edit })`, a theme) outlives the extension that set it. The
  plugin reads its options from its own closure, or keeps them beside the plugin
  (`WeakMap<Plugin, …>`); state drawn from them (highlighted lines) notes which options it was
  drawn with and is drawn again when the plugin's differ.
- A feature's parts are members of it, as Wordgard's `heading.keyBindings` (naming.md R4): its node
  spec is `<feature>.spec` (`codeBlock.spec`, `embed.spec`), or `<feature>.<node>Spec` for a second
  node (`embed.bookmarkSpec`), for a schema of your own; one made from options is a function
  (`mentions.spec(options)`). Its attribute reader is `<feature>.attrsOf`, its key handlers and
  helpers are members too (`codeBlock.exitOnTripleEnter`, `link.isSafeURL`). A spec that only the
  feature reads isn't exported.
- A package with a React interface has a root `define<Feature>` that owns its plugin state and keys
  (`linkPopover`, `blockHandle`, `bubbleMenu`), so they don't depend on a component
  being mounted. Its hooks read that state, and throw when the extension is missing.

## Commands

A command is a ProseMirror `Command`, so it works with `prosemirror-commands` and with
`view.dispatch`. The shape is prosemirror-commands' own, and CodeMirror's: **a command that takes
no arguments is the command itself**, a value, as `joinBackward`, `undo` and `selectAll` are; **one
that takes arguments is a command creator**, a function of its arguments that returns the `Command`,
as `setBlockType(type, attrs)` is.

```ts fragment
bold.toggle(view.state, view.dispatch);
heading.set({ level: 2 })(state, dispatch);
keymap.of({ "Mod-b": bold.toggle, "Mod-Alt-2": heading.set({ level: 2 }) });
review.accept(id);
```

- **A creator's caller always gives it something.** This is a house rule, stricter than
  prosemirror-commands, which has a creator callable with nothing: `splitBlockAs(splitNode?)`. Here a command whose arguments would all be
  optional is the command itself, doing what it does with none, and each other form is a creator of
  its own with required arguments, named for what it takes, so there is one way to write each call.
  So:
  - a command for the selection's block is a value, and the same for another block is `…At(pos)`:
    `codeBlock.toggleWrap` and `codeBlock.toggleWrapAt(pos)`, `mediaBlock.remove` and `mediaBlock.removeAt(pos)`,
    `autocompletion.accept` and `autocompletion.acceptAt(index)`;
  - a command with a configured form is a value, and the configured form a creator named for what
    it adds: `find.open` and `find.openWith(query)`, `autocompletion.open` and `autocompletion.openWith("/")`,
    `math.close` and `math.closeTo("before")`, `color.toggleHighlight` and `color.toggleBackground(color)`;
  - a creator whose argument has no natural default needs it: `heading.set({ level: 2 })`,
    `table.insert({ rows: 3, columns: 3 })`, `columns.insert(2)`.

  One with none at all is never wrapped in a function: `bold.toggle`, not `bold.toggle()`. `npm run
  check` fails on an exported creator that can be called with no arguments
  (`scripts/check-commands.mjs`); a rest parameter, as `sequence(...commands)` has, counts as given.
- **Where a command's block goes.** A block is named by `pos`, the position directly before it, as
  ProseMirror's own `tr.setNodeMarkup(pos, …)` and `NodeSelection.create(doc, pos)` name it. Every
  command puts it in one of two places:
  - **first and required, in an `…At` creator**, beside a value for the selection's block:
    `folding.toggle` and `folding.toggleAt(pos)`, `mediaBlock.remove` and `mediaBlock.removeAt(pos)`,
    `math.openAt(pos, { select })`, `blockActions.selectAt(pos)`;
  - **last and optional, in a setter**, after the value it sets, the selection's block without it:
    `codeBlock.setWrap(wrap, pos?)`, `blockWidth.set(width, pos?)`, `columns.setWidths(widths, pos?)` and
    `columns.previewWidths(widths, pos?)`, `embed.convert(to, pos?)`, `dateMentions.setDate(value, pos?)`.
    What else narrows the block goes in one options object with it, never as a positional optional
    after another: `mediaBlock.setAttrs(attrs, { pos, name: "image" })`, `mediaBlock.setLink(url, { attrs, pos })`.
    `scripts/check-commands.mjs` fails on a creator with two optional parameters in a row, but
    core's `toggleMark(type, attrs?, options?)`, which keeps prosemirror-commands' signature.

  A creator with no form for the selection's block takes its `pos` first with no `At` to tell it
  apart (`insertParagraph(pos)`, `blockActions.insertAt(pos, { above })`). Table's commands are the one family
  that names its subject rather than a block: they take the table's position first
  (`table.toggleHeaderAt(tablePos, "row")`, `table.moveLineAt(tablePos, …)`), as the table is what they
  change. `scripts/check-commands.mjs` fails on a `pos` anywhere else.
- Called without `dispatch`, a command only answers whether it applies, and changes nothing. That is
  how a toolbar disables a button. It answers from the state it is given, building no state of its
  own (no `state.apply`, no `EditorState.create`), as prosemirror-commands' do, and builds no
  transaction unless its answer is whether that change can be made, as `splitBlock` works its
  answer out on one (`turnInto(command, { children: true })` does too: its blocks leave only when
  the command can take them in, which only running it says). The repo's `test/dry-runs.test.ts` asks every command
  `scripts/check-commands.mjs --list` finds, on many selections, with no `dispatch`, with no view and
  with a view in no document. It fails on one that throws, makes a state, dispatches or focuses the
  view, or reads `state.tr` or steps a transform outside an upstream command listed by name with its
  reason (`splitListItem`, say). The one throw is a mistake in the calling code, not a command that
  doesn't apply.
- One command per action, each named for it (`table.insertLineAt`, `table.removeLineAt`), never one
  command switched by a string argument.
- Commands of several steps compose with `Command.sequence(a, b)`: each runs on the real state the one
  before it left, they go out as one transaction and one undo step, and if one fails none apply.
  Asked without `dispatch`, each is asked of the state as it is, and none runs. A step that only
  applies after another (a heading made a paragraph, then wrapped in a list) is one transform
  instead, so its dry run is right.
- **Named commands** follow the same rule: core's `enter`, `deleteBackward`, `deleteForward`,
  `indent` and `outdent`, and those made with `Command.define({ name, keys, fallback })`
  (`color.toggleHighlight`, `linkPopover.edit`, `composer.send`), are values, with methods besides. Other extensions
  extend one with `command.handler.of(fn)`. Keys bind to the named command, so a key, a button and a
  mobile return key run the same handlers. What a key means besides the command (Enter in a
  list starts an item where it would send) is `command.keyHandler.of(fn)`, which only its keys run: a
  button that runs the command (Send) never does.
- A command ProseMirror's own packages export keeps its name only with their signature: core's
  `toggleMark(type, attrs?, options?)`, `setBlockType` and `wrapIn` are prosemirror-commands' own.
  Used as they ship them, they are theirs: `undo` and `redo` from prosemirror-history, `findNext` and
  `findPrev` from prosemirror-search. A command of ours that does something else has a name of its own.
- **One verb pair per meaning.** What takes a proposed change in is `accept`, and what drops it is
  `reject`, wherever the change came from: `review.accept(id)`, `review.reject(id)`,
  `review.acceptAll`, `review.rejectAll`. Opening and closing something the editor shows is
  `open`/`close` (`find.open`, `find.close`); showing and hiding a layer over the text is `show`/`hide`
  (`review.show`, `review.hide`).

## Keys

Keys are one model: `keymap.of(keys)` (prosemirror-keymap's bindings, as a facet), at a precedence.
A key a higher keymap handles never reaches a lower one.

- **Bind keys to named commands**, not to functions: a host that sends with ⌘Enter moves `composer.send`'s
  keys, it doesn't write a second send. `command.keys(keys)` binds a named command to other keys in
  place of its defaults (the highest `keys` wins), and `command.keys([])` takes it off them.
- **A feature's own shortcut is a named command, never a `key` option**: ⌘K is `linkPopover.edit`, ⌘/
  `blockHandle.openMenu`, ⌘⌥E `math.insertInline`, ⌘⇧H `color.toggleHighlight`, Alt+F10 `bubbleMenu.focus`. A host moves
  it with `linkPopover.edit.keys(["Mod-Shift-k"])` and takes it off with `linkPopover.edit.keys([])`, the one way to
  rebind every key. What names the key to people (a hint, a tooltip, `aria-keyshortcuts`) reads
  `Command.keysOf(state, command)`, so it says the key the host chose.
- **Unbind a key with `null`**: `Prec.high(keymap.of({ Tab: null }))` takes Tab
  from every keymap below it, so the browser has it (focus moves on). Modifier order doesn't matter.
  A key that should do nothing at all, the browser's own action included (⌘B in a box without
  bold), is bound to a command that does nothing: `keymap.of({ "Mod-b": () => true })`.
- **Precedence decides who gets a key first**: an open menu's keys are bound at `highest`, a message
  box's named commands at `high`, an extension's own keys at `default`, and a named command's keys
  by default at `low`, under anything bound to the same key. That is why an open `@` menu's Enter
  picks rather than sends: it is above the send.
- A **key behavior** is a small extension that binds one named command, named
  `<command>On<Key>()` for what it does: `composer.sendOnModEnter()`, `composer.newLineOnEnter()`,
  `composer.editLastOnArrowUp()`, or for the key handler it adds (`composer.continueListOnSend()`). It is named for its
  behaviour, not as a feature, because it adds no feature, only says which key runs one. Compose them with `union`, one per
  command, and override one with a bind above it:
  `union(composer.sendOnModEnter(), Prec.high(composer.send.keys(["Mod-Enter", "Alt-Enter"])))`.
  Which blocks and marks a box takes is its schema's (`message({ blocks })`), not its keys'.
- Nothing in a package's API is named for a product it imitates: no `slack` preset, no `linear`
  option. Product names stay in demos, styles (looks) and their parity tests.
- A component's own shortcut, while it is mounted, is `useKeymap(keys, { prec })` in React:
  `useExtension(prec(keymap.of(keys)))` whose commands are the latest render's.
- **A key that belongs to an IME composition is the IME's.** In the editor's text, keymaps go
  through `composingKeymap` and a `handleKeyDown` asks `isComposing(view, event)`. A text field of
  its own (a link's, an equation's, find's, an app's title) asks `isComposingKey(event)` first, of
  every key, before it acts on Enter: `isComposing` alone misses Safari, which sends the Enter that
  commits Japanese, Chinese or Korean text after `compositionend`, with keyCode 229 or, as
  prosemirror-view handles it, as the first key within 500ms. In React, pass `e.nativeEvent`.

## Reading state

Helpers that read are functions of a state (or a view, or anything with a `state`), never commands,
and are named for what they return:

| Shape | Returns | Examples |
|---|---|---|
| `<thing>Of(state)` | A plugin's state, or a value worked out from the state | `modeOf`, `findOf`, `autocompletionOf`, `changesOf`, `blockTypesOf` |
| `is<Thing>(state)` | Yes or no | `mode.isEditable`, `isActive(state, "heading", { level: 2 })`, `isBlockSelection` |
| `<thing>At(state, pos)` | The same, at a position | `blockIds.at`, `comments.at`, `linkPopover.previewTargetAt` |

A plugin's state changes through effects: `StateEffect.define<T>({ name })` makes one, a command adds it with
`StateEffect.add(tr, effect.of(value))`, and the plugin reads it in its `apply`. Never through
`tr.setMeta`, whose key and value nothing types.

A transaction can carry several effects of one kind (`Command.sequence(comments.add(a), comments.add(b))`), so
a plugin whose state an effect changes reads them all, in order, as CodeMirror's `StateField.update`
loops over `tr.effects`: `for (const e of effectsIn(tr)) if (e.is(addEffect)) …`, or, for one kind,
`for (const value of StateEffect.valuesOf(tr, addEffect)) …`. Only a kind
declared to set one whole value, `StateEffect.define<T>({ name })`, may be read last-wins with
`StateEffect.valuesOf(tr, effect).at(-1)`; the types refuse `effectOf` on any other, so an effect that adds or changes
part of a value can't lose one of two.

A plugin given as an object is shared by every editor made from the extension, and a factory's
plugin is the editor's own, so neither keeps what changes per editor in a module's variables. What a state needs is plugin state; what a view
needs (timers, listeners, elements, a parser it frees) is in the plugin's view, as ProseMirror's
plugin views hold DOM and timers. One that a command, a listener or a hook reaches is a
`ViewPlugin`, found with `plugin.get(view)`, as CodeMirror's `view.plugin(p)`:

```ts fragment
class Press implements PluginView {
  at: { x: number; y: number } | null = null;
  // …listens on view.dom, and stops in destroy()
}
const presses = ViewPlugin.define((view) => new Press(view), { name: "presses" });
const pressing = union(presses, plugin.of(new Plugin({ props: { handleScrollToSelection: (view) => !!presses.get(view)?.at } })));
```

No map is keyed by a view. A closure keeps only what every editor can share: a loaded module, a
cache keyed by an immutable value. DOM is made in the view's own document (`view.dom.ownerDocument`,
its `defaultView`), never the global `document` or `window`, and a node is told by `nodeType`
(`isDOMElement`, `isDOMNode`), never `instanceof Element`, so an editor works in an iframe, as
prosemirror-view's own code does.

## Events

Something that happens because of a transaction (a callback runs, focus moves into a toolbar) is an
**event**: an effect that no plugin state keeps, heard by a listener. It is never a counter in
plugin state for a view or a hook to compare with the last one it saw.

```ts fragment
// The package: the command dispatches the effect, and nothing stores it.
export const bubbleMenu.focusRequested = StateEffect.define<null>({ name: "bubbleMenu.focusRequested" });
dispatch(StateEffect.add(state.tr, bubbleMenu.focusRequested.of(null)).setMeta("addToHistory", false));

// Heard in an extension…
effectListener(cancelled, (_, { view }) => handlersOf(view).onCancel?.());
// …or in a component, with the latest render's closure.
useEffectListener(bubbleMenu.focusRequested, () => toolbar.current?.focus());
```

- **One mechanism, after CodeMirror's.** `transactionListener` is core's one listener facet, as
  `EditorView.updateListener` is CodeMirror's: each listener gets a `TransactionUpdate`
  (`{ view, transactions, startState, state, untracked }`) for every dispatch the view applies, its
  appended transactions included, once each, in order, after the view has drawn it. `effectListener(type,
  fn)` is a listener for one kind of effect, and `useEffectListener(type, fn)` in
  `@editor-components/react` is the same for a component. `addTransactionListener(view, fn)` adds
  one to a running view, which is how the hook works without reconfiguring the editor (so it works
  under a `<ProseMirror>` whose state the app keeps too).
- **Why not a counter.** A counter makes state of something that isn't, every hook that reads it
  keeps a ref of the last value it saw, and a dry run of a command must not bump it. A listener hears
  the transaction itself, so it fires once per transaction, and never for a command asked without
  `dispatch`.
- **Why a log, not the state before.** React draws only the newest of several states dispatched in
  one task, so a plugin view's `update(view, prevState)` can skip a state, and the effects of the
  transaction that made it. So the view records what it applies where it applies it (core's
  `dispatchTransaction` for a plain view, `recordTransactions` (`@editor-components/core/binding`) in one whose state you keep, and
  `Editor.Root`), never in a plugin's `apply`, and when it draws it tells its listeners of each
  dispatch since the state it last told of, then lets go of them. A state holds no state before it,
  nothing is kept without a view, and a state the view was given unrecorded (or more than a hundred
  dispatches before one draw) is one update with `untracked: true` and the two states, never silence.
- **Effects that hold positions move.** Positions in an effect are in the document its transaction
  makes. An effect kind that holds one has a `map` (`StateEffect.define({ name, map })`, CodeMirror's
  `StateEffect.define({ map })`), so the effect follows its text when the transaction is applied
  after other changes (`sequence`, a rebase in `Editor.Root`), and is dropped when its text is gone.
- **Where events don't go.** An effect travels with the transaction it was dispatched with, on the
  peer that dispatched it: another peer's edit arrives as a transaction of its own, which that
  peer's listeners hear, without the first peer's effects. A listener that reports changes (comments'
  `onChange`) skips remote transactions with `isRemoteTransaction`, as a plugin that writes does.
- **Data stays in options.** What a package asks the app for and waits on (an upload, a link's
  title, `onSend`'s promise) is a function the app gives it, not an event.

## Hooks: `use*`

- A hook is `use<Feature>(options?)`. Its options type is `Use<Feature>Options`, and a hook that
  returns an object has a named return type `Use<Feature>`: `useBubbleMenu(options?): UseBubbleMenu`.
- A hook or part inside a node view reads the node it is in from context, never from a `nodeProps`
  prop: `useNodeProps()` gives react-prosemirror's `nodeProps` to anything inside a component that
  `nodeComponents` draws. It takes only its options: `useCodeBlock()`, `useMediaBlock()`,
  `useTableOfContents(options?)`.
- A hook reads the editor through `useEditorState(select, equal?)` with a selector, so a component
  re-renders only when what it selected changes.
- A command that follows a prop runs from `useCommandEffect(() => command, deps)`, as `useEffect` runs a
  function: made as `useMemo` makes a value, run after React commits and again when `deps` change,
  and without taking focus. Never from a
  layout effect, whose dispatch would flush React mid-commit, nor from a `queueMicrotask` of the
  hook's own. `useCommand()` is for event handlers: it gives the text its focus back, as a button does.
  `Editor.Root`'s own `mode` prop is the one exception: the root owns the store, which it sets
  synchronously, so it sets the mode from a layout effect and the new mode is drawn in the same paint.
- A controlled prop is a client of the command that sets the same value, never a second way to write
  it: `Editor.Root`'s `mode` runs `mode.set`, so a part that ran `mode.set` and the prop never hold the
  mode apart.
- A hook adds keys with `useExtension(extension)` only for what it draws: Tab moving focus into the
  link popover lives while the popover's hook does. State and keys that work without it are the
  root extension's.

## Popovers, menus and props

Nothing in the packages positions itself, dismisses itself or traps focus. A hook says when and
where something shows; you put it in a popover of your own (Base UI's `Popover`, `Menu` or
`Combobox`, or any Floating UI positioner). Every such hook returns the same shape:

| Field | Meaning |
|---|---|
| `open` | Whether it shows. |
| `anchor` | What to position against: a `VirtualAnchor`, or `null` while there is nothing to anchor to. Pass it to the positioner as it is. |
| `popupProps` | Spread on the popover's popup: its ref, `data-slot`, and the handlers that keep it open while focus or the pointer is inside it. |
| `partProps` | Spread on every other popup the widget opens in its own portal (a submenu, a color menu), so moving into one doesn't count as leaving. |
| `<part>Props` | Spread on one part: `dragProps` on a drag handle. |
| `get<Part>Props(arg)` | Props that depend on an argument, from a function: `getLinkProps(heading)`, `getDragProps(axis)`. |
| `menuOpen`, `setMenuOpen(open)` | A menu the hook keeps: Base UI's `open` and `onOpenChange`. Others follow the same pattern (`pickerOpen`, `setPickerOpen`). |
| `close(options?)` | Closes a popover that the editor opened (the link popover, find). It gives the text its focus back unless `{ focus: false }` (a click went elsewhere): `CloseOptions` from `@editor-components/react`, which a hook's own options extend (`MathCloseOptions` adds `exit`). |

### Anchors

An anchor is a `VirtualAnchor` value from `@editor-components/react`: an object with
`getBoundingClientRect()` and an optional `contextElement`, the shape Base UI's `anchor` and Floating
UI's virtual references take.

- It is a **value, not a function**. A hook gives a new object when what it stands for changes (another
  block, another link), so a positioner re-anchors, and keeps the same object otherwise.
- It measures each time it is asked, so it follows edits, scrolling and resizing.
- Make one with `rangeAnchor(view, { from, to })` (a range of text), `lineAnchor(view, pos)` (the cursor's
  line) or `elementAnchor(find, fallback)` (an element looked up each time). `useAutocomplete()`
  gives one for the query being completed.

### Parts

Headless parts are components grouped under the feature's name: `Toolbar.Root`, `Find.Root`,
`LinkPopover.Root`. A `Root` takes its hook's result as `value`, and `onValueChange` where the value is
the app's to keep. They render no classes, and no part takes `nodeProps`.

- Each part's element has `data-slot="<feature>-<part>"` (`autocomplete-item`), so a style can select
  it.
- State a style depends on is a `data-*` attribute: `data-highlighted`, `data-mode="edit"`,
  `data-dragging`.
- Every package part that draws an element forwards a `ref` to it (`forwardRef`, so it works under
  React 18 too), as Base UI's parts do; its props (`useRender.ComponentProps<T>`) include `ref`. A
  `Root` that draws nothing takes none. The registry's items, like shadcn/ui's own components, take
  `ref` as a prop, and so need React 19.
- A part's props type is exported only in its namespace (`Find.RootProps`, `CodeBlock.ButtonProps`),
  never as a top-level alias beside it. What a hook returns (`UseFind`, `TableDragProps`) is
  top-level, as the hook is. Node views (`…View`) and whole views given to an option
  (`MermaidPreview`) are top-level too: they are not composed from parts.
- Every part that draws an element takes `render`, as Base UI's: an element of yours drawn in its
  place with the part's props merged over (class names joined, styles merged, both handlers and both
  refs kept), or a function of the part's props. A part draws through `Part` from
  `@editor-components/react`, so each takes it the same way. Node views and `Editor.Content` don't:
  ProseMirror owns their elements.
- A name in an accessible name's place is `aria-label`, never a `label` prop of its own.
- A part runs the app's handler first, then does its own work unless the app called
  `e.preventDefault()`, as Base UI's parts do. It never replaces a handler it was given: a part
  that must prevent the default itself (a press that keeps focus in the text) still calls the app's.
- An app's `disabled` only adds to a part's own reasons: `disabled={busy}` turns a part off while
  `busy`, but `disabled={false}` never turns on one whose command doesn't apply or whose mode can't
  edit (`Toolbar.Button`, `LinkPopover.Edit`, `Find.Replace`).

### The registry

The registry's items are written as shadcn/ui writes its parts, on the user's own shadcn/ui parts:

- Every exported component that draws an element takes that element's props and passes the rest on:
  `function X({ className, ...props }: React.ComponentProps<"div">)`, or
  `React.ComponentProps<typeof PopoverContent>` for one drawn by a part; `className` is merged with `cn`
  after the item's own. One that draws nothing of its own (a provider, or a set of separate popups)
  says so in `scripts/check-registry-parts.mjs`.
- Its element has `data-slot="<item>-<part>"`, kebab case from the part's name (`MediaToolbarButton`,
  `media-toolbar-button`); the item's main part is `data-slot="<item>"`. A part drawn by a headless
  package's part keeps that part's slot (`code-copy`), which the package's CSS selects.
- A floating part the editor anchors (to the selection, a link, a block) sits in the user's `Popover`,
  `DropdownMenu` or `Tooltip` root, and composes Base UI's positioner and popup itself
  (`EditorPopoverContent`, `EditorMenuContent`, `EditorTooltip`), as shadcn/ui's Combobox does: the
  user's Content parts pass on only `side` and `align`, and the editor's need `anchor`, the collision
  props and its portal `container`. These draw nothing of their own, so the editor's tokens are its
  only look, and the user's parts stay as the CLI wrote them.
- No part reads a token in script (`getComputedStyle`): a gap or an offset is a margin on the popup
  by its `data-side`, a delay or a default side is a prop (`EditorTooltipProvider`).

`npm run check` fails on a part that takes no props or a slot named otherwise.

### `data-*` attributes

One convention, in parts, node views, `toDOM` and CSS alike, so a style selects anything the same way:

- **An element that draws a node** has `data-node="<node name>"`, the ProseMirror name in
  kebab-case, as `data-in` and `data-after` write it, since Tailwind reads `_` in a variant as a
  space: a callout is `<aside data-node="callout">`, a column row `[data-node="column-list"]`, a
  to-do `[data-node="checklist-item"]`. Its `toDOM`, its node view and its `parseDOM` rule all use it.
- **A part, inside a node or beside it**, has `data-slot="<feature>-<part>"`: `checklist-box`,
  `mention-icon`, `callout-body`, `toggle-button`, `page-cover`, `media-block` (the figure every media
  node view draws, beside its `data-node`), `collaborator-caret`.
- **Everything else on `data-*` is a state or a value**: `data-selected`, `data-empty`,
  `data-checked="true"`, `data-kind="person"`, `data-status="uploading"`. A decoration that marks a
  range of text (`data-comment`, `data-inactive-selection`) is a state of that text.

`npm run check` fails on a bare flag (`data-x=""`) in the packages or the registry that isn't a known
state (`scripts/check-data-attrs.mjs`): a new element is named with `data-node` or `data-slot`.
- Words a part shows are English unless an app gives others in a `<Feature>Labels` context, an
  interface and a context of the same name. The context takes any of them, and the rest stay
  English: `<MediaLabels.Provider value={{ caption: "Légende" }}>`. The English words aren't
  exported, as prosemirror-menu exports none of its titles.

## Options and names

- Options are objects, never positional booleans: `list.continueOrExit`.
- An option is named for what it does, not for the product it imitates: `tabNests`,
  `keepFirstHeading`, `codeBlock.exitOnTripleEnter()`.
- A behaviour that adds to a feature is an extension beside it, not a boolean option of it, as the
  composer's key behaviours are: `union(codeBlock(), codeBlock.exitOnTripleEnter())`. An options
  interface has at most three boolean fields (`scripts/check-api.mjs`); a set of named behaviours
  is a list (`typography({ rules })`).
- A string value an option takes is kebab-case, as a `data-*` attribute that reflects it is:
  `show: "at-caret"`, `edit: "in-place"`, `"day-month-year"`. A single word is lowercase. A type is
  named for one value of it (`EmojiRank`, as `rank` takes it). `scripts/check-api.mjs` refuses a
  camelCase value in any published union.
- Node and mark names are ProseMirror's own where one exists (`paragraph`, `strong`, `code_block`,
  `bullet_list`), so documents stay portable. Node and mark names and their attributes are stored in
  documents, so they are part of the public API: renaming one is a breaking change.

## Types

- No `any`, no non-null `!` and no cast in a package's sources. Narrow instead: `instanceof`, a type
  guard, a check that throws with a message saying what is wrong.
- Where the type system can't say what is true (a facet's output read from a map of many facets,
  ProseMirror's private `input`), the cast is in one small named helper with a comment saying
  why, and `scripts/casts-allowed.json` lists it. Biome refuses `any` and `!`; `npm run check` runs
  `scripts/check-casts.mjs`, which refuses any other cast.

## Diagnostics

Every error a package throws and every warning it logs has a code, so a test, a log or an error
boundary can switch on it rather than on its words, which may change in any release.

- **A code is `<package>/<what>`**, in kebab-case: `core/not-in-schema`, `comments/range-outside-doc`.
  The package is the one that raises it. A code is API: renaming one is a breaking change; its
  message isn't.
- **An error is a standard one with a `code`**, as Node's own errors are:
  `throw editorError("columns/no-block", "No block at 4 to place beside", { kind: RangeError })`. Its
  `kind` is ProseMirror's: `RangeError` for a position or value out of range (so
  `instanceof RangeError` still tells a bad position), `TypeError` for a value of the wrong kind,
  `Error` for a mistake in how the editor is put together (a hook outside its part, an extension
  missing). An error that comes from somewhere else (a completion source's, KaTeX's) is passed on as
  it is, or as the `cause` of one of ours.
- **Catch by code:** `error.code === "core/duplicate-name"`.
- **A warning is `logWarning(code, message)`**: `console.warn` with the code after the words. Only
  for a mistake that doesn't stop the editor, and only in development
  (`process.env.NODE_ENV !== "production"`). An error the editor recovers from but a person should
  see (a completion source that failed) is `console.error(editorError(code, message, { cause }))`.

`npm run check` fails on a `new Error`, `new RangeError`, `new TypeError` or `console.*` in a
package's sources, on a code that isn't its package's, and on a code raised as two kinds
(`scripts/check-diagnostics.mjs`). It writes the table below from the sources
(`node scripts/check-diagnostics.mjs --write`), and fails when the table is stale.

<!-- diagnostics:start -->
| Code | Raised as | Message |
| --- | --- | --- |
| `autocomplete/outside-root` | Error | <Autocomplete.<part>> must be inside <Autocomplete.Root>. |
| `autocomplete/source-failed` | Error | A completion source's answer failed: the menu shows nothing for it. |
| `block-handle/missing-extension` | Error | useBlockHandle needs blockHandle() in the editor's extension. |
| `block-handle/outside-root` | Error | <BlockHandle.<part>> must be inside <BlockHandle.Root>. |
| `block-selection/invalid-json` | RangeError | Invalid input for BlockSelection.fromJSON |
| `block-selection/not-sibling-blocks` | RangeError | A block selection needs two positions between sibling blocks, not <pos> and <pos> |
| `code-block/outside-block` | Error | useCodeBlock must be inside a code block's header or preview. |
| `code-highlights/line-out-of-range` | RangeError | Line <line> is past the block's <…> lines. |
| `code-highlights/unknown-language` | Error | No @pierre/highlights language "<name>" |
| `collaboration/missing-cursors` | Error | useCollaborators needs collaborationCursors(), or a binding's cursors (yjsSync.cursors), in the editor's extension. |
| `collaboration/not-in-schema` | RangeError | "<name>" isn't in the editor's schema. |
| `columns/no-block` | RangeError | No block at <at> to place beside |
| `comments/no-item` | RangeError | No item at <i> |
| `comments/range-outside-doc` | RangeError | Comment range <from>-<to> is outside the document |
| `composer/missing-extension` | Error | Composer.Root: put composer() in the editor's extension. |
| `composer/no-attachment` | Error | Composer.Attachment: give it an attachment, or put it inside Composer.Attachments. |
| `composer/no-attachments` | warning | useComposer().addAttachments: the box takes no files. Make its extension with composer({ attachments: true }). |
| `composer/outside-attachment` | Error | useAttachment: call it inside a Composer.Attachment. |
| `composer/send-failed` | warning | onSend failed, and the message came back into the box: <…>. Give onSendError to say so. |
| `core/config-conflict` | RangeError | Config merge conflict for field "<key>". |
| `core/dispatch-in-listener` | Error | A change listener dispatched, but the change it hears isn't applied yet. Dispatch after it, from an effect or a microtask. |
| `core/duplicate-name` | RangeError | Two different values for "<name>" in <facet>: give each name once. |
| `core/facet-cycle` | Error | <name> is computed from itself. |
| `core/menu-item-threw` | Error | The menu item <…> threw when asked whether it applies. A command asked without a dispatch returns false where it can't run. |
| `core/no-doc-node` | Error | No `doc` node: add doc() from @editor-components/extensions, or a `doc` in nodeSpecs.of(). |
| `core/no-dom` | Error | <what> needs a DOM. On the server, pass the document as JSON instead. |
| `core/no-empty-doc` | RangeError | "<name>" can't be made empty: its content needs a node that can't be made by itself. |
| `core/no-text-node` | Error | No `text` node: add doc() from @editor-components/extensions, or a `text` in nodeSpecs.of(). |
| `core/no-transaction-log` | Error | addTransactionListener needs a state made with resolveExtension() or createState(), whose views tell of their transactions. |
| `core/not-an-extension` | TypeError | Not an extension: make one with facet.of() or union(). |
| `core/not-in-schema` | Error | "<what>" isn't in this editor's schema, which is fixed when the state is made. Add it to the editor's own extension. |
| `core/static-facet` | Error | <name> is static: its inputs can't be computed. |
| `core/undeclared-facet` | Error | A computed input read <name>, which isn't among its dependencies. |
| `embed/no-block` | RangeError | No block at <pos> to make into <name> |
| `extensions/invalid-block-width` | RangeError | A <type> can't be <…> wide |
| `extensions/not-in-schema` | RangeError | The node "<name>" isn't in this editor's schema: add the extension that defines it to the editor's own extension. |
| `find/outside-root` | Error | <Find.<part>> must be inside <Find.Root>. |
| `link-popover/missing-extension` | Error | useLinkPopover needs linkPopover() in the editor's extension. |
| `link-popover/outside-root` | Error | <LinkPopover.<part>> must be inside <LinkPopover.Root>. |
| `markdown/no-rules` | Error | This editor has no Markdown rules: its features bring them (`heading()`), or add some with `markdownRule.of`. |
| `math/no-equation` | RangeError | No equation at <pos>. |
| `media/invalid-align` | RangeError | Unknown media alignment: <…> |
| `media/invalid-aspect-ratio` | RangeError | Unknown media aspect ratio: <…> |
| `media/invalid-width` | RangeError | Unknown media width: <…> |
| `media/not-data-url` | TypeError | Not read as a data: URL |
| `media/outside-root` | Error | MediaBlock parts go inside <MediaBlock.Root>. |
| `mentions/missing-extension` | Error | useDatePicker needs dateMentions() in the editor's extension. |
| `message/no-content` | Error | Message.Root: give it the message, as `content` or `markdownSource`. |
| `message/no-markdown-rules` | Error | Message.Root: `markdownSource` needs Markdown rules in the extension (each package's define*Markdown()). |
| `message/outside-root` | Error | useMessage must be called inside <Message.Root>. |
| `page/invalid-attr` | RangeError | A page's <attr> can't be <…> |
| `page/outside-root` | Error | <PageHeader.<part>> must be inside <PageHeader.Root>. |
| `react/extension-changed` | warning | Editor.Root reads `extension` and `schema` once, when it mounts, and ignored a new one. Make the extension outside the component or with useMemo; add to it while the editor runs with useExtension or useCompartment, or give the Root a new `key` to start again with another. |
| `react/extension-outside-root` | Error | useExtension adds plugins to the state Editor.Root keeps. Under a <ProseMirror> whose state is yours, put the extension in that state. |
| `react/outside-editor` | Error | <hook> must be called inside <Editor.Root> or a react-prosemirror <ProseMirror>. |
| `react/outside-node-view` | Error | useNodeProps() is for a component inside a node view drawn through nodeComponents.of(). |
| `react/transaction-dropped` | warning | The editor dropped a transaction made from a state it has moved past, which can't be rebased: it carries a plugin's own state for that older document (an undo does), or it was made from a state older than the one the view shows. |
| `review/block-marks-not-kept` | warning | This edit can't be suggested: the collaboration binding doesn't keep marks on blocks, where it would be recorded. Type within a block, or switch to editing. |
| `table-of-contents/component-with-filter` | Error | tableOfContents.views: a component of your own takes its filter through useTableOfContents. |
| `table/invalid-colwidth` | TypeError | colwidth must be null or an array of numbers |
| `table/outside-root` | Error | <TableControls.<part>> must be inside <TableControls.Root>. |
<!-- diagnostics:end -->

## Dependencies

| Kind | How it is declared | Why |
|---|---|---|
| ProseMirror modules (`prosemirror-*`) and `@handlewithcare/react-prosemirror` | Peer dependency, with a matching dev dependency, one range per module across the repository | Plugin keys, step types and selection classes must come from a single copy in the app. |
| Other `@editor-components/*` packages | Peer dependency | One copy of each package's plugin keys and facets. |
| `react`, `react-dom`, `@editor-components/react` | Peer dependency, optional (`peerDependenciesMeta`) when only the `/react` entry needs them | The root entry works without React. |
| `@editor-components/markdown` | Peer dependency, optional, for the `/markdown` entry | The root entry works without Markdown. |
| A large library the app may already have, or loads itself (`mermaid`, `@pierre/highlights`) | Peer dependency | The app picks its version and loads it once. |
| React Aria (`react-aria`, `react-stately`, `@react-aria/live-announcer`) | Peer dependency, optional, for the `/react` entry | Apps that use React Aria themselves hold one copy, not one per package, and its versions don't drift apart. |
| A library used inside the package only (`katex`) | Dependency | It needs no single instance, and the app needn't know about it. |

- `@editor-components/*` ranges cover the current prerelease (`^1.0.0-alpha.0`); every package is
  released at the same version.
- A peer that only types use (`import type`) is still declared, so the types resolve.
- A peer's range is a range (`^1.0.0-alpha.4`), never one exact version, so the app can take fixes.
  `npm run check:pack` refuses an exact one.

## Remote edits

In a collaborative editor, a transaction can bring in another peer's edit: from y-prosemirror,
prosemirror-collab, Automerge or Loro. Every peer runs the same plugins on that transaction, so a
plugin that writes in response to it writes once per peer, and the peers disagree. These rules keep
the packages safe under any collaboration binding:

1. **Only the peer that made an edit derives from it.** A plugin that writes in `appendTransaction`
   (an id for a new block, a normalized attribute, a trailing paragraph) skips transactions that
   bring in another peer's edit. The peer that made the edit already wrote what it needed, and that
   write arrives with it.
2. **Make a normalizer idempotent.** Run on a document that is already normal, it writes nothing, so
   two peers that both run it converge.
3. **Never refuse a remote or composing transaction.** A `filterTransaction` that returns false for
   another peer's edit leaves the documents different for good. One that returns false during IME
   composition breaks typing in Chinese, Japanese and Korean. Limits (a character limit) refuse
   local input only.
4. **Tell remote from local with `isRemoteTransaction(tr, state)`** from core, never by
   `addToHistory`. Local transactions that stay out of undo (selection-only updates, UI state, a
   normalizer) set `addToHistory: false` too. A binding adds the `remoteEffect` effect to the transactions
   it dispatches, or is recognised by its own plugin key through the `remoteTransaction` facet;
   never by a plugin's name. The collaboration adapters do this for their bindings, so no app
   writes it: each binding's sync is a `define…Sync` (`yjsSync`, `loroSync`,
   `automergeSync`) that registers its own test.
5. **Map positions through every transaction.** Plugin state that holds positions (a hovered block,
   a dismissed link, a comment anchor) maps them through `tr.mapping`, so another peer's edit above
   moves them rather than breaking them.
6. **Store only what can't be derived from the document.** A node's attributes hold what the author
   chose (a URL, a width), not what code computes from them (an embed's provider, its frame's
   address, a heading's number), which two peers or two versions of a package could compute
   differently. A media block's `aspectRatio` is the one kind of derived value stored: a fact about
   the file itself, read from it once (as it uploads, or as a link goes in) by the peer that put it
   in. It can't be worked out from the document, only by loading the file, and every reader needs it
   before the file loads to keep the block's box from jumping. The same file gives every peer the
   same value, so storing it can't make two documents disagree. A value is stored this way only when
   all three hold: it describes the source rather than the document, it is costly or impossible to
   read again, and the first paint needs it.
7. **Keep in-progress state where peers can see it.** State that only the local peer has, such as an
   upload's progress in a decoration, shows as an empty block to everyone else. Store a marker in the
   document if other peers need to know.
8. **UI state is not an edit.** Opening a menu or a find bar dispatches a transaction with an effect
   (`StateEffect.define` from core), no document change, and `addToHistory: false`. So does an event
   (asking a toolbar for focus), which only listeners hear.

Test a plugin that writes to the document with two peers (`test-utils` runs peers through
prosemirror-collab): check that both documents end the same and that neither wrote anything twice.

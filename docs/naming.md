# Naming

How every `@editor-components/*` package names things. [api-conventions.md](./api-conventions.md)
says how the API is shaped (options, commands, events, parts). This note says what things are
called. Where the two disagree, this note wins, and the rename table at the end lists what changes.
[rubric.md](./rubric.md) is how audits score the code against both.

The bar is **Marijn-quality code underneath and Tiptap-grade ergonomics on top**. The rules come from
reading CodeMirror 6 (`@codemirror/state`, `view`, `commands`, `language`, `autocomplete`, `search`,
`lint`, `basic-setup`) and Wordgard 0.8.0, Marijn Haverbeke's rich-text editor rebuilt in the
CodeMirror 6 style ([wordgard.net](https://wordgard.net/docs/),
[source](https://code.haverbeke.berlin/wordgard/wordgard)). Each rule below says what it is, why
(citing CodeMirror or Wordgard), and what it looks like here.

Links in this note use these short forms:

- `cm/state/facet.ts` is `https://github.com/codemirror/state/blob/main/src/facet.ts`, and the other
  `cm/…` paths work the same way.
- `wg/schema/block.ts` is `https://code.haverbeke.berlin/wordgard/wordgard/src/branch/main/src/schema/block.ts`.

## What the sources do

### Nouns and verbs

Marijn's whole API turns on one split. **An extension is a noun, and a command is a verb.**

| Kind | CodeMirror | Wordgard |
|---|---|---|
| Extension constructor: a noun, called, returns an `Extension` | `history()`, `closeBrackets()`, `autocompletion()`, `lintGutter()`, `search()`, `dropCursor()`, `placeholder()` | `history()`, `heading()`, `strong()`, `bulletList()`, `codeBlock()`, `link()`, `collab()`, `menuBar()`, `fullSchema()` |
| Command: a verb, a value (never called to make it) | `undo`, `selectAll`, `toggleComment`, `cursorLineDown`, `insertNewlineAndIndent`, `openSearchPanel`, `acceptCompletion` | `undo`, `enter`, `selectAll`, `toggleMark`, `setTextblockType`, `wrapBlock`, `deleteWord`, `moveByLine` |
| Keymap: a noun naming the bindings, a value | `defaultKeymap`, `historyKeymap`, `searchKeymap`, `completionKeymap` | `KeyBinding.defaultKeymap`, `heading.keyBindings`, `strong.keyBinding` |
| Query: a noun phrase for what it returns | `undoDepth`, `diagnosticCount`, `completionStatus`, `searchPanelOpen`, `getSearchQuery` | `undoDepth`, `listIsActive`, `collab.getSyncedVersion`, `collab.hasUnsentUpdate` |

CodeMirror's commands are long and regular: subject, then unit, then direction
(`cursorCharLeft`, `selectGroupForward`, `deleteLineBoundaryBackward`; `cm/commands/commands.ts`).
Wordgard shortens the family by moving the variable part into a parameter
(`moveByUnit({ dir, extend })`, `deleteUnit("backward")`; `wg/command/commands.ts`), which works
because Wordgard commands take a parameter. A command never reads as a noun and an extension never
reads as a verb. When the natural word is both, CodeMirror takes the noun form:
`autocompletion()`, not `autocomplete()`.

### Facets and the singular-versus-plural rule

A facet is named for **what one input is**, not for what it collects:

- `keymap` (`cm/view/keymap.ts`): `Facet.define<readonly KeyBinding[]>`. One input is one keymap,
  meaning one array of bindings, so the name is singular even though the input is an array.
- `EditorView.updateListener`, `EditorView.inputHandler`, `EditorView.exceptionSink`,
  `EditorState.transactionFilter` (`cm/view/editorview.ts`, `cm/state/state.ts`): one function per
  input, so the names are singular.
- `EditorView.decorations`, `EditorView.atomicRanges`: one input is a set, so the names are plural.
- `EditorView.contentAttributes`, `EditorView.editorAttributes`: one input is a record of several
  attributes keyed by name, so the names are plural.
- Wordgard keeps the rule and sharpens it. `GardState.schemaElement` takes
  `Schema.Element | readonly Schema.Element[]` and is still singular, because the unit is one
  element. The same goes for `GardState.parseRule`, `KeyBinding.source`, `Wordgard.styleModule`,
  `Wordgard.transactionListener`, `Wordgard.pasteHandler` and `editorPlugin` (`wg/state/state.ts`,
  `wg/editor/editor.ts`).

A facet made by a function call rather than read as a value is a function named for the record it
takes: `EditorView.domEventHandlers({ keydown })`, `EditorView.theme({ ... })`. Plural record
facets are what ProseMirror's own props look like (`nodeViews: { table: ... }`).

### `define`, `of`, `from`, `compute`

- **Primitives are made with a static `define`** and never with a bare function:
  `Facet.define`, `StateField.define`, `StateEffect.define`, `Annotation.define`
  (`cm/state/facet.ts`, `cm/state/transaction.ts`). Wordgard makes every primitive this way, and
  the constructors are private: `GardState.Facet.define`, `GardState.Field.define`,
  `GardState.Field.Derived.define`, `Transaction.Effect.define`, `Transaction.Annotation.define`,
  `GardState.Compartment.define(name?)`, `InputRule.define`, `Widget.define`, `PhraseSet.define`,
  `Plot.define("Paragraph", spec)`, `Mark.Type.define`, `Node.Group.define`, `Node.Role.define`,
  `Menu.Button.define`.
- **CodeMirror's one exception is `new Compartment()`**, which takes nothing. Wordgard removes the
  exception: `Compartment.define(name?)` with a private constructor, so every primitive is defined
  the same way and has a debugging name (`wg/state/state.ts`).
- **`of` makes an input or an instance**: `facet.of(value)`, `effectType.of(value)`,
  `compartment.of(ext)`, `Heading.of(2)` (a tag with its parameter), `KeyBinding.of(spec)`.
- **`from` and `compute` derive inputs from state**: `facet.from(field, get?)`,
  `facet.compute(deps, get)` and `computeN`. Wordgard renames `compute` to `derive` and `deriveN`
  and tracks dependencies itself, so callers no longer pass `deps`.
- **`name` is an option of every `define`**, used only for debugging and `toString`
  (`Facet:keymap`, `Effect:announce`).

### Options, booleans, events, predicates, getters, suffixes

- **Options objects are typed `<Thing>Config`**: `CompletionConfig`, `CloseBracketConfig`,
  `HistoryConfig`, `collab.Config`. **Spec objects for primitives are `<Thing>Spec`**:
  `StateFieldSpec`, `GardState.Field.Spec`, `KeyBinding.Spec`, `InputRule.Spec`, `Widget.Spec`.
  Wordgard puts spec types in their primitive's namespace instead of a prefix.
- **A boolean option is named for what is on when it is true**, with no `is`, `enable` or `use`
  prefix. Often it is a `verbOnTrigger` phrase: `activateOnTyping`, `closeOnBlur`, `selectOnOpen`,
  `aboveCursor`, `caseSensitive`, `wholeWord`, `defaultKeymap` (`cm/autocomplete/config.ts`,
  `cm/search/search.ts`). Spec booleans are bare adjectives: `defining`, `isolating`, `selectable`,
  `inlineContent`. Wordgard's menu button predicates are `active` and `enable`, not `isActive`.
- **Events and listeners.** A function that only hears is a `*Listener` (`updateListener`,
  `transactionListener`) or `*Observer` (`domEventObservers`). A function that can consume, by
  returning `true`, is a `*Handler` (`domEventHandlers`, `inputHandler`, `scrollHandler`,
  `pasteHandler`, `dropHandler`, `command.handler`). A sink is a `*Sink` (`exceptionSink`).
  CodeMirror's docs spell out the difference between `domEventHandlers` and `domEventObservers`.
- **Predicates.** Exported predicates are noun phrases (`searchPanelOpen(state)`) or use `has`
  (`hasNextSnippetField`, `collab.hasUnsentUpdate`). The `is` form shows up on transactions and
  ranges (`tr.isUserEvent`, `effect.is(type)`). Marijn mixes `get*` with bare nouns
  (`getSearchQuery` next to `completionStatus`), so we pick one form (rule R30).
- **Getters versus methods.** A getter is cheap and takes no argument: `state.doc`,
  `state.selection`, `view.hasFocus`, `state.readOnly`, `state.sel`. A method takes an argument or
  costs something: `state.facet(f)`, `state.field(f)`, `view.posAtCoords(...)`.
- **Suffixes.** `*Field` is an exported state field (`historyField`, `history.field`). `*State` is a
  field's value type (`CompletionState`). `*Effect` is added only **when the plain verb is already
  a command or function**: `setDiagnostics` is a function, so its effect is `setDiagnosticsEffect`;
  `startCompletion` is a command, so its effect is `startCompletionEffect`. When the verb is free,
  the effect is the bare verb: `setSearchQuery`, `EditorView.announce`, `StateEffect.reconfigure`,
  `Wordgard.scrollIntoView`. `*Keymap` is a binding array.
- **No product names.** CodeMirror ships `emacsStyleKeymap` (named for a style, not a product), and
  `basicSetup` or `minimalSetup`, never a VS Code preset. Wordgard's `fullSchema()` and
  `basicSchema()` are named for what they hold. Third-party names appear only where they name a
  data format or library being read (`@codemirror/legacy-modes`, `wordgard/highlight-code`'s
  `JavaScript`, `CSS`).

### Module shape

- **Files are small and cohesive.** In the eight CodeMirror packages read, the median `src/*.ts` is
  244 lines over 78 files. Only `view/editorview.ts` (1,250) and `commands/commands.ts` (1,124) pass
  1,000. Wordgard's median is 201 lines. Its largest files are its kernels: `doc/change.ts` 1,579,
  `editor/tile.ts` 1,428, `state/state.ts` 1,213. A feature file is one feature: `schema/mark.ts`,
  `schema/link.ts`, `editor/placeholder.ts` (43 lines), `editor/dropcursor.ts` (96).
- **The top-level export surface is small, and related names live in namespaces.** Wordgard's
  `editor` entry exports about 16 top-level names (`Wordgard`, `KeyBinding`, `Decoration`,
  `Widget`, `Panel`, `Tooltip`, `Dialog`, `InputRule`, `menuBar`, `placeholder`, `dropCursor`, ...).
  Everything else is a static or namespace member: `Wordgard.updateListener`, `KeyBinding.Group`,
  `Decoration.Point.widget`. The guide gives the reason: namespaces "help with autocompletion and
  avoid long import lists".
- **A feature is a function merged with a namespace of its parts.** `heading()` returns
  `[schemaElement.of(Heading), heading.button1, ..., heading.keyBindings, heading.createOnHash]`,
  and `heading.keyBindings`, `heading.button1` and `heading.createOnHash` are exported so you can
  take one without the rest (`wg/schema/block.ts`). `history()` has `history.field`,
  `history.isolate` and `history.invertedEffects` (`wg/history/history.ts`).
- **Doc comments are one-line contracts.** Source uses `///`. The first sentence states what the
  thing is or does in the present tense ("Create a history extension with the given
  configuration."), then come conditions, defaults ("Defaults to 100.") and `{@link}`s. `@internal`
  hides an export from the docs. The build turns `///` into `/** */` in the `.d.ts`, so editors
  show it on hover.
- **Bundles are an array literal of features.** `basicSetup` and `minimalSetup`
  (`codemirror/basic-setup/src/codemirror.ts`) are constants, `[lineNumbers(), history(), ...,
  keymap.of([...defaultKeymap, ...historyKeymap])]`, and "This extension does not allow
  customization": you copy the array and edit it. Wordgard's `basicSchema()`, `inlineSchema()` and
  `fullSchema()` are functions with no options that return arrays of feature calls, and they nest
  (`inlineMarks()` contains `basicMarks()`; `wg/schema/bundle.ts`).

## What Wordgard changes from ProseMirror

From [Migrating from ProseMirror](https://wordgard.net/docs/prosemirror/), the
[system guide](https://wordgard.net/docs/guide/) and the source.

| ProseMirror | Wordgard | Copy? |
|---|---|---|
| One `Schema` built from `nodes` and `marks` spec maps keyed by name | Node and mark **types are values** made by `Plot.define("Paragraph", spec)`, `Leaf.define`, `Mark.Type.define<T>("CodeBlockLanguage", spec)`, and exported as PascalCase constants (`Paragraph`, `Heading`, `Strong` in `wordgard/types`). The schema is built from the `GardState.schemaElement` facet at configuration time. `Schema.Override` changes relationships without redefining a type. | Partly. We keep ProseMirror's name-keyed specs, contributed with `nodeSpecs.of({...})` (R12). |
| `attrs` (many, untyped) | One typed **parameter** per node (`Heading.of(2)`), and optional attributes become marks on the node (`Alignment`, `Direction`, `CodeBlockLanguage`) | No. We keep attrs and type them with `attrsReader` (R19). |
| Content expressions | Each plot lists its allowed children. Other invariants are `Correction`s, which run inside the transaction. | No. This is the document model. |
| `toDOM` and `parseDOM` | One declarative `shape` (`{ element: "p" }`, `{ structure: level => Elt.mk("h" + level, [0]) }`) produces both | Later. The "Not yet" list already has it. |
| `(state, dispatch, view) => boolean` commands | `Command<Param> = (wg, param) => boolean \| Transaction.Spec`, plus `Command.Pure` (state only, testable without a view). `Command.handlers.of(cmd, fn)` lets an extension take over a command, which is identified by function identity. `Command.bind(cmd, param)` binds a parameter. | Already copied as named commands (`Command.define`, `.handler`). The `can` check stays ProseMirror's dispatch-less call (R24). |
| Plugins with `state` and `props` | An extension tree with `GardState.prec`. Plugin state becomes `GardState.Field`, props become facets, and view plugins become `Wordgard.Plugin`. | Already copied: facets, priority, compartments. |
| Decorations: `DecorationSet` | Separate `PointSet` and `RangeSet`, plus **tag decorations** that style every node of a type. `decoratePlots` decorates by query. | No, for now. |
| Node views | Tag decorations plus `Widget.define({ render, connect, disconnect, eq })`. Most node views disappear into `shape`. | Copy the `connect` and `disconnect` names if we add widget lifecycle. |
| Transactions and steps, `setMeta` | Immutable transactions built from a spec (`{ changes, selection, effects, annotations, userEvent }`). `ChangeSet` replaces steps and mapping. Metadata becomes `Annotation`, and state changes become `Effect`s that map through changes. | Already copied: typed effects with `map`. `userEvent` is in "Not yet". |
| `inputRules({ rules })` with `InputRule` and `wrappingInputRule` | `InputRule.define(spec)`, `InputRule.wrapping(...)` and `InputRule.textblockType(...)`. A rule is itself an extension and is exported as a named part of its feature (`heading.createOnHash`). | **Copy the naming**: name each rule for what it does, and expose it as a part of its feature (R14). |
| `keymap({ "Mod-b": cmd })` | One `KeyBinding.of({ key, run, description, group })` per binding. Each binding is an extension, `description` is a phrase, and `group` (`KeyBinding.Group.Inline`, `Block`, `History`) feeds `keyBindingHelp`. `KeyBinding.lookupByDescription` finds a key for a label. | **Copy description and group** when we build key help. We keep record keymaps (`keymap.of({...})`) and named commands. |
| `prosemirror-collab` | `collab(config)` merged with a namespace: `collab.receive`, `collab.sendableUpdate`, `collab.hasUnsentUpdate`, `collab.getSyncedVersion`, `collab.getClientID` | **Copy the shape**: the sync feature and its functions in one namespace (R15). |
| `prosemirror-menu`, title strings | `Menu.Button.define({ run, active, enable, label, parent, rank })`. Every string is a `PhraseSet.ref("tag")`. `phrases.translate({...})` and `translatePartial` return extensions, so translation is a facet and works outside React. | **Copy the facet, not the set.** Translation is a facet, so node views, `aria-label`s written in `toDOM`, and announcements are translated too, but the keys are CodeMirror's: the English inline (R37). |
| `EditorView` | `Wordgard`, with async batched DOM, a drawn cursor and `Wordgard.theme` | No. This is the view. |

**Copy outright:**

1. A feature function merged with a namespace of its parts (`heading.keys`, `heading.inputRule`).
2. Every primitive made with `X.define(spec)`, each with a debugging `name`.
3. Facets named for one input.
4. Bundles that are option-free arrays of feature calls.
5. `PhraseSet` for every user-visible string, translated through a facet.
6. Each input rule named for its trigger (`createOnHash`).
7. The sync feature's helpers in its own namespace (`collab.receive`).

## Rules

Each rule has three parts: **what**, *because* (the source), and *ours* (the example).

### Features

**R1. A feature is a bare noun, called with one optional options object, returning an `Extension`.**
*Because:* `history()`, `closeBrackets()` and `markdown()` in CodeMirror, and `heading()`,
`strong()` and `codeBlock()` in Wordgard. The noun says what the editor gains, and the call says it
is configured here. A `define` prefix on every feature adds six characters to the word people type
most and hides which `define`s really are primitives.
*Ours:* `doc()`, `paragraph()`, `heading({ levels: 4 })`, `list()`, `bold()`, `history()`,
`markdown()`, `codeBlock()`, `mentions({ ... })`.

**R2. A feature that adds one node or mark is named for it, in camelCase. A feature that adds a
system is named for the system.**
*Because:* Wordgard's `paragraph()` adds `Paragraph`, `strong()` adds `Strong` and `codeBlock()`
adds `CodeBlock`. `collab()`, `history()` and `tables()` name systems. CodeMirror's
`autocompletion()` and `lintGutter()` do the same.
*Ours:* `horizontalRule()` adds `horizontal_rule`, and `codeBlock()` adds `code_block`.
`blockSelection()`, `comments()` and `review()` are systems. Plural when it adds a family:
`mentions()`, `columns()`, `comments()`, `suggestions()`.

**R3. When the bare word is first a verb, or is already a command's name, use the noun form.**
*Because:* CodeMirror's `autocompletion()` is not `autocomplete()`, and its `search()` extension is
not `openSearchPanel`. Its rule is that a command never reads as an extension.
*Ours:* `autocompletion()`. `toggleHeading` and `toggleList` are commands, so the collapsible blocks
become `collapsibleHeading()` and `collapsibleList()`. Their node names (`toggle_heading`) stay,
because they are stored in documents. `find()` stays: its family is already `Find.Root`, `useFind`
and `find.open`, and nothing else is named `find`.

**R4. A feature exposes its parts as members of a namespace merged with the function.**
*Because:* `heading.keyBindings`, `heading.createOnHash`, `strong.button` and `history.isolate`
(`wg/schema/block.ts`, `wg/history/history.ts`). You can take one part without the rest, and the
docs list parts under their feature.
*Ours:* `heading.spec`, `heading.attrsOf`, `heading.keys(levels)` and `heading.inputRule(levels)`
(functions when they depend on options), `codeBlock.spec`, `history.isolate`.

```ts fragment
export function heading({ levels = 4 }: HeadingOptions = {}) {
  return union(nodeSpecs.of({ heading: heading.spec }), heading.keys(levels), heading.inputRule(levels));
}
export namespace heading {
  export const spec = { ... } satisfies NodeSpec;
  export const attrsOf = attrsReader(spec.attrs);
}
```

**R5. Options are `<Feature>Options`, a top-level type.**
*Because:* CodeMirror's `CompletionConfig` and `HistoryConfig` are top-level. Wordgard mixes
`collab.Config` with a top-level `HistoryConfig`. We keep `Options` instead of `Config`, because
that is what this codebase and Tiptap already say, and one word everywhere matters more than
matching CodeMirror.
*Ours:* `heading(options?: HeadingOptions)`, `autocompletion(options?: AutocompletionOptions)`.

### Primitives

**R6. Primitives are made by a static `define` on their type: `Facet.define()`, `StateEffect.define()`,
`Command.define()`, `Compartment.define()` and `ViewPlugin.define()`.**
*Because:* `Facet.define`, `StateField.define` and `StateEffect.define` (`cm/state/facet.ts`), and
Wordgard's private constructors with `define` everywhere. A `define` call marks a new identity: a
facet, effect or command that other code recognizes by `===`.
*Ours:*

```ts fragment
export const completionSource = Facet.define<CompletionSource>({ name: "completionSource" });
export const setOpen = StateEffect.define<boolean>({ name: "setOpen" });
export const sendMessage = Command.define({ name: "sendMessage", keys: ["Enter"] });
export const counter = ViewPlugin.define((view) => new Counter(view), { name: "counter" });
```

The effect type is CodeMirror's word, `StateEffect`, not `Effect`, so it never reads as React's
`useEffect` beside `useCommandEffect`. A `ViewPlugin` is an `Extension` itself, as CodeMirror's is:
`union(counter, …)`, never `plugin.of(new Plugin({ view: counter.view }))`. Its spec comes last
(`ViewPlugin.define(create, { name })`), as every other `define` takes its spec.

**R7. Compartments are `Compartment.define(name)`, not `new Compartment()`, and the name is required.**
*Because:* CodeMirror's `new Compartment()` is its one primitive made with `new`. Wordgard replaced
it with `Compartment.define(name?)` (`wg/state/state.ts`). Our `defineCompartment` already takes a
name, and `core/cant-swap` quotes that name in its message. With `define`, every primitive is
written one way and keeps its debugging name.
*Ours:* `const placeholderSlot = Compartment.define("placeholder")`. The name is required, as every
other `define`'s is (R11): `core/cant-swap` has nothing else to quote.

**R8. The type and its namespace share the name, and spec types live in the namespace.**
*Because:* Wordgard uses `GardState.Facet.Spec`, `Transaction.Effect.Type`, `KeyBinding.Spec` and
`Command.Pure`, and the guide gives the reason: autocompletion and short import lists.
*Ours:* `Facet<I, O>` and `Facet.Spec`. `Effect<T>`, `Effect.Type<T>` (was `EffectType`),
`Effect.SetType<T>` (was `SetEffectType`) and `Effect.Spec` (was `EffectSpec`). `Command`,
`Command.Named` (was `NamedCommand`) and `Command.Options` (was `CommandOptions`).

**R9. `Command` is ProseMirror's `Command` type plus our `Command` value. Core exports both, so no
file imports `Command` from `prosemirror-state`.**
*Because:* `prosemirror-state`'s `Command` is type-only, so a value named `Command` can merge with
it. If a file imports both, the names collide, which is the same reason we never write `Node.define`
next to prosemirror-model's `Node` class.
*Ours:* `import { Command } from "@editor-components/core"` gives `Command` (the type) and
`Command.define` (the value). Biome restricts the `prosemirror-state` import of `Command` in
packages.

**R10. A named command's methods never shadow `Function.prototype`. `command.bind(keys)` becomes
`command.keys(keys)`.**
*Because:* a named command is a function, so a `bind` property hides JavaScript's own
`Function.prototype.bind`. Wordgard's `Command.bind(cmd, param)` also means something else (binding
a parameter). Reading keys is already `keysOf(state, command)`.
*Ours:* `composer.send.keys(["Mod-Enter"])` and `linkPopover.edit.keys([])`. `.handler.of(fn)` and
`.keyHandler.of(fn)` stay, because they are nouns for the extension they return, like `facet.of`.
They are singular facets, one handler per input, where Wordgard's `Command.handlers` is plural.

**R11. Every `define` takes a `name` for debugging, used in `toString` and error messages.**
*Because:* `Facet.Spec.name`, `Field.Spec.name`, `Effect.define({ name })` and
`Compartment.define(name)` in Wordgard, which print as `Facet:keymap`.
*Ours:* `Facet.define({ name: "blockType" })` and `StateEffect.define<boolean>({ name: "setOpen" })`.

### Contributions

**R12. Everything an extension is made of goes in through a facet's `of`. A facet is named for one
input: singular when an input is one thing, plural when one input holds several things keyed by
name.**
*Because:* `keymap` (one keymap per input), `updateListener`, `transactionFilter` and Wordgard's
`schemaElement` (one element, even when given an array) are singular. `contentAttributes` (a record
of attributes) and ProseMirror's `nodeViews` prop (a record keyed by node name) are plural.
*Ours:*

| Facet | One input | Example |
|---|---|---|
| `nodeSpecs` | a record of node specs by name | `nodeSpecs.of({ heading: spec })` |
| `markSpecs` | a record of mark specs by name | `markSpecs.of({ strong: spec })` |
| `nodeViews` | a record of node views by name | `nodeViews.of({ table: (node) => new TableView(node) })` |
| `nodeComponents`, `markComponents` | a record of components by name | `nodeComponents.of({ image: ImageView })` |
| `markdownRule` | one rule (nodes, marks and tokens it reads and writes) | `markdownRule.of({ nodes, tokens })` |
| `keymap` | one keymap (a record of keys) | `keymap.of({ "Mod-b": bold.toggle })` |
| `inputRule` | one rule (or the rules one call makes) | `inputRule.of(rule)` |
| `nodeAttr` | one attribute on some node types | `nodeAttr.of({ type: "*", attr: "id", ... })` |
| `plugin` | one ProseMirror plugin or a list of them; an editor's own is computed, as Wordgard's `editorPlugin` is made per editor | `plugin.compute([], ({ schema }) => [a, b])` |
| `transactionListener` | one listener | `transactionListener.of(fn)` |
| `completionSource`, `blockType`, `embedProvider`, `filePasteHandler`, `fileDropHandler`, `correction`, `announcement`, `ownUndoEvent`, `positionFinder`, `sendRule`, `link.pasteChoice`, `clipboard.sourceReader`, `clipboard.blockParser`, `clipboard.inlineParser`, `keptPosition`, `blockMark`, a command's `handler` | one of each | `completionSource.of(people)` |

The record facets (`nodeSpecs`, `markSpecs`, `nodeComponents`, `markComponents`) are keyed by name
across inputs, and precedence settles a name given twice: a name given at a higher precedence
replaces the one below it, so `Prec.high(nodeSpecs.of({ doc }))` swaps the document node, and two
different values for one name at one precedence throw a `RangeError` (`core/duplicate-name`). The
same object given twice is kept once. This refines "keyed by name": the rename pass found no
caller that wanted a merge.

**R13. Never `Node.define`, `NodeSpec.of`, `Mark.define` or `Plugin.of`.**
*Because:* `Node`, `NodeSpec`, `Mark`, `MarkSpec`, `Plugin` and `Schema` are prosemirror-model's and
prosemirror-state's own exports. A value of ours with the same name would collide in every file
that uses both, and would say we own a concept we don't. Wordgard can use `Plot.define` and
`Mark.Type.define` because it owns its model. We don't.
*Ours:* `nodeSpecs.of({...})` and `markSpecs.of({...})`, lowercase facet values with plural names.

**R14. An input rule, keymap or other part inside a feature is named for what triggers it or what it
does, and exported as a member of the feature.**
*Because:* Wordgard's `heading.createOnHash`, `heading.keyBindings` and `strong.keyBinding`.
*Ours:* `list.createOnDash`, `codeBlock.createOnBackticks`, `heading.keys(levels)`.

**R15. A sync or collaboration feature puts its helpers in its namespace.**
*Because:* Wordgard's `collab()` with `collab.receive`, `collab.sendableUpdate`,
`collab.hasUnsentUpdate` and `collab.getSyncedVersion` (`wg/collab/collab.ts`).
*Ours:* `yjsSync()` with `yjsSync.cursors()`, `yjsSync.positions()` and `yjsSync.undo()`;
`loroSync.cursors()`; `automergeSync.cursors()`. The same holds for a feature that keeps who is here:
`collaborationCursors.set(collaborators)` and `collaborationCursors.collaboratorsOf(state)`.

### Companions, presets and bundles

**R16. A feature's Markdown rules fold into the feature, and its React views fold into a feature of
the same name in its `/react` entry.**
*Because:* a Wordgard feature brings its schema element, keys, buttons and input rules in one call
(`strong()`, `heading()`), and a node type's DOM is part of its definition (`shape`). Neither has a
second extension per format. A companion call that people must remember (`defineHeadingMarkdown()`
beside `defineHeading()`) is the bug class this removes.
*Ours:*

- `heading()` includes `markdownRule.of({ ... })`. The rules are plain data and writer functions,
  so the root entry still never loads markdown-it. Only `markdown()` (from
  `@editor-components/markdown`, which reads the facet; `markdownCopy()` with `markdownPaste()`)
  loads it. The `markdownRule` facet and the
  writer helpers move to an entry with no markdown-it import (`@editor-components/core` or
  `@editor-components/markdown/rules`).
- `import { codeBlock } from "@editor-components/code-block/react"` is the root `codeBlock()` plus
  its views. That replaces `union(defineCodeBlock(), defineCodeBlockViews())`. The root entry
  still never imports React.

As built, the feature includes its rules, so `heading()` alone reads and writes Markdown;
`heading.markdown` is the member for taking the rules without the rest. A member is a value when
the rules don't depend on the feature's options (`heading.markdown`, `bold.markdown`), and a
function of the options it reads when they do (`codeBlock.markdown({ captions })`,
`color.markdown({ highlight })`, `mentions.markdown({ kinds })`). The facet and the writer helpers
moved to `@editor-components/markdown/rules`, an entry with no markdown-it or prosemirror-markdown
in it (`scripts/check-markdown-free.mjs` checks that every feature entry bundles without them).
`defineExtensionsMarkdown` is gone: each feature brings its own. In `/react`, the views are a member
too (`codeBlock.views(options)`, `math.views`), for an app that adds the root feature itself.

**R17. A preset is named for its behaviour, never for a product.**
*Because:* CodeMirror's `emacsStyleKeymap`, `basicSetup` and `minimalSetup`, and Wordgard's
`fullSchema()`. Neither ships a product's preset.
*Ours:* `sendOnEnter()`, `sendOnModEnter()`, `newLineOnShiftEnter()`, `leaveCodeOnTripleEnter()`,
`pasteAsAttachment()`. A library we bind to may name its binding
(`yjsSync()`, `automergeSync()`, `mermaid()`). A clipboard format is named for the format, not the
app that writes it (`blockJSON` reads the block-JSON clipboard format). A product name may appear in demos, registry blocks and their parity tests (`chatGPTMenus()`).

**R18. A bundle is an array of feature calls, named `<scope>Setup`, and takes no options.**
*Because:* `basicSetup` and `minimalSetup` "do not allow customization". You copy the array. The
same holds for Wordgard's `basicSchema()` and `fullSchema()`. A bundle with options becomes a
second, worse API for every feature it holds.
*Ours:* `basicSetup()` replaces `defineBasicExtension(options)`. Choices it takes today (`lists`,
`blockquote`, the opt-ins) become editing the array, which the registry already invites. This
refines the current options-taking bundle.

As built, `basicSetup()` takes no options, and its doc comment and README say to copy it.
`BasicExtensionOptions` and the `lists: "flat"` choice are gone. The repo's own tests that want
flat lists use `flatListSetup()` from `@editor-components/test-utils`: a copy of the
array with `flatList()`, which is the move the README asks of an app. It is not a published
bundle; a second setup in `basic` would bring back the choice R18 removes.

### Typed attrs and collisions

**R19. Typed attributes are read through `attrsReader(spec.attrs)`, exported as
`<feature>.attrsOf` (or `<node>AttrsOf` until namespaces land). There are no casts.**
*Because:* Wordgard types its single parameter (`Heading.of(2)`, `Plot.Type.define<T>`), so
`node.param` is typed. ProseMirror's `attrs` is `any`, so we get the same guarantee from the spec,
and `check-helpers.mjs` already refuses `.attrs.x` outside the readers.
*Ours:* `heading.attrsOf(node).level` is a `number`.

**R20. Known collisions.** The import wins. A local variable in a file that imports a feature takes a
more specific name, and a bare noun that is also an upstream export wraps that export.

| Name | Collides with | How |
|---|---|---|
| `history` | `prosemirror-history`'s `history()` and core's `history` helpers | Ours wraps it: `history()` returns an `Extension` that includes prosemirror-history's plugin and the `undo`/`redo` handlers, as CodeMirror's `history()` bundles `historyField` and keys. Packages import prosemirror-history as `import * as pmHistory`. Core's history helpers become members (`history.isolate`, `history.groupOf`). |
| `keymap` | `prosemirror-keymap`'s `keymap(bindings)` (returns a `Plugin`) | Ours is the facet, CodeMirror's exact name and shape. Core is the only importer of prosemirror-keymap, as `import { keymap as keymapPlugin }`. |
| `text` | Every `text` local, `getText`, the DOM `Text` type | **Fold `text` into `doc()`**. Wordgard's text leaf is built in (`Leaf.Text`), and its doc features are `blockDoc()` and `inlineDoc()`. A schema can't exist without `text`, so a separate feature is a call nobody may forget. |
| `doc` | `state.doc`, `const { doc } = state` | `doc()` stays as decided. In the few files that import it (bundles, tests), destructure as `const { doc: content } = state`. Wordgard's `blockDoc()` and `inlineDoc()` avoid the clash, and are the fallback if it bites. |
| `link` | `link` locals (an href), the `link-popover` package, `linkLookups` | `link()` is the mark feature. The popover is `linkPopover()`, and locals are `href` or `url`. |
| `list` | `list` locals (arrays), `toggleList` command, `flatList()` | `list()` is the nested-list feature. Locals are `items`. `flatList()` is the other model. |
| `file` | `File`, `file` locals in upload code | `file()` adds the `file` node. Upload code names its locals `upload` or `blob`. |
| `toggleHeading`, `toggleList` | the commands of the same names | `collapsibleHeading()` and `collapsibleList()` (R3). |
| `gapCursor`, `dropCursor` | `prosemirror-gapcursor`'s `gapCursor()`, `prosemirror-dropcursor` | `gapCursor()` wraps it. Ours is `dropIndicator()`, so no clash. |
| `Command` | `prosemirror-state`'s `Command` type | Merge (R9). |
| `uploadPresence` | media's facet of the uploader's presence | The facet keeps the name and is exported. `defineUploadPresence(presence)` becomes `uploadPresence.of(presence)` (R12), with no wrapper, as `fileDropHandler.of`. |
| `emojiCompletions` | emoji's maker of the `:` `CompletionSource` | The extension takes the noun: `emojiCompletions(options)` adds the source and turns completions on. The maker is named for what it returns, `emojiCompletionSource(options)`, and stays in emoji's `#internal`, for its React hook. |
| `collaborationCursors` | collaboration's own `collaborationCursors`, a plugin maker with the adapters' options | One feature: `collaborationCursors(options)` is the public extension, with only `collaborators` and `idleAfter`. An adapter passes its shared activity through `cursorsWith`, which stays internal, so `yjsCursors()`, `loroCursors()` and `automergeCursors()` are that one feature over their binding. |

### Commands

**R21. A command is a verb phrase. With no arguments it is the command itself. With arguments it is a
creator.**
*Because:* `undo`, `selectAll` and `toggleComment` are values in CodeMirror. Wordgard's commands are
values that take a `param` instead of being creators, but ProseMirror's `Command` has no parameter,
so a creator is our version of Wordgard's `Command.bind(cmd, param)`.
*Ours:* `bold.toggle` and `heading.set({ level: 2 })`. See api-conventions.md, Commands.

**R22. The verbs are `toggleX`, `setX`, `insertX`, `removeX`, `openX`/`closeX`, `showX`/`hideX`,
`acceptX`/`rejectX`, `moveX`, `selectX`, `exitX`, and one meaning per verb.**
*Because:* CodeMirror uses `toggleComment`, `insertNewline`, `deleteLine`, `openSearchPanel` with
`closeSearchPanel`, `moveLineUp` and `selectAll`. Wordgard uses `toggleMark`, `toggleList`,
`setTextblockType`, `setAlignment`, `insertText`, `deleteWord`, `wrapBlock` with `unwrapBlock`,
`addRow` with `deleteRow`.
*Ours:*

- `toggleX` flips between on and off: `bold.toggle`, `heading.toggle({ level })`.
- `setX(value)` sets a value: `mode.set("view")`, `codeBlock.setWrap(wrap, pos?)`.
- `insertX` adds new content: `table.insert({ rows, columns })`, `blockActions.insertAt(pos)`.
- `removeX` takes a block or part away: `codeBlock.remove`, `table.removeLineAt(pos, line)`. Never
  `delete`, a reserved word that can't be destructured and that the declaration file writes as
  `_a as delete`. `deleteBackward` and `deleteForward` delete text, as CodeMirror's
  `deleteCharBackward` does.
- `exitX` moves the cursor out of a block: `codeBlock.exit`, `blockquote.exit`, `list.continueOrExit`,
  ProseMirror's `exitCode`. A preset is named for the command it binds: `codeBlock.exitOnTripleEnter()`
  binds `codeBlock.exitAfterBlankLines`.
- `openX` and `closeX` are for UI the editor shows: `find.open`, `find.close`.
- `showX` and `hideX` are for a layer over the text: `review.show`, `review.hide`.
- `acceptX` and `rejectX` are for a proposed change.

**R23. A command family varies by its last words: subject, then unit, then direction.**
*Because:* CodeMirror's `cursorCharLeft`, `selectGroupForward` and `deleteLineBoundaryBackward`.
*Ours:* `blockActions.moveUp` and `blockActions.moveDown`, `blockActions.selectAt(pos)`, `table.removeLineAt`.

A creator whose position is required puts it first and says so with `…At` (`table.toggleHeaderAt(pos,
axis)`, `codeBlock.removeAt(pos)`); one whose position is optional takes it last (`codeBlock.setWrap(wrap,
pos?)`). A command at the cursor and its `…At` form share the rest of the name (`folding.toggle`,
`folding.toggleAt(pos)`).

**R24. "Can it run?" is the command called without `dispatch`. There is no `canX` function and no
`can()` chain.**
*Because:* this is ProseMirror's own contract. Wordgard gets the same answer by calling a
`Command.Pure` with `{ state }` and discarding the spec it returns. Its menu items take separate
`active` and `enable` predicates rather than a second set of `can*` functions. CodeMirror commands
have no dry run at all, which is a reason to keep ours honest (`test/dry-runs.test.ts`).
*Ours:* `bold.toggle(state)` returns whether it applies. Whether it is already active is
`isActive(state, "strong")`. A hook field that answers the question is the bare adjective
(`UseComposer.sendable`, `UseFind.replaceable`, `UseEmbedToolbar.convertible`). Where the dry run
can't answer, because a named command claims its key even with nothing to do, the reader is a
predicate: `composer.isSendable(state)`.

### Options

**R25. A boolean option is named for what is on when true, with no `is`, `enable`, `use` or
`disable` prefix. When it is a trigger, it is `verbOnTrigger`.**
*Because:* `activateOnTyping`, `closeOnBlur`, `selectOnOpen`, `caseSensitive` and `defaultKeymap` in
`cm/autocomplete/config.ts` and `cm/search/search.ts`.
*Ours:* `closeOnBlur`, `tabNests`, `keepFirstHeading`. The same `verbOnTrigger` grammar names the key
behaviours (`sendOnEnter()`), so an option and a preset read alike.

**R26. A predicate field in a spec is a bare adjective. A predicate function exported on its own
starts with `is` or `has`.**
*Because:* Wordgard's `Menu.Button.define({ active, enable })` and ProseMirror's own `selectable`,
`defining` and `atom` are fields. CodeMirror's `hasNextSnippetField` is a function.
*Ours:* `blockType.of({ active: (state) => ... })` (was `isActive`). The exported function is
`isActive(state, name, attrs)`.

### Events, listeners and effects

**R27. `*Listener` hears, `*Handler` can consume (returns `true`), and React props are `on*`.**
*Because:* `updateListener` versus `domEventHandlers`, `inputHandler` and `pasteHandler` in
CodeMirror and Wordgard. CodeMirror's split between `domEventHandlers` and `domEventObservers` is
the same split.
*Ours:* `transactionListener.of(fn)`, `filePasteHandler.of(fn)`, `onEffect(type, fn)`,
`useEffectListener`, and props like `onSend` and `onValueChange`.

**R28. An effect that changes state is an imperative verb. It gets an `Effect` suffix only when the
plain verb is already a command or function.**
*Because:* `setSearchQuery` and `EditorView.announce` are bare verbs. `setDiagnosticsEffect` (because
`setDiagnostics` is a function) and `startCompletionEffect` (because `startCompletion` is a command)
have the suffix.
*Ours:* `setOpen`, `addUploads` and `flipFold` are bare verbs. `startEffect` and `closeEffect` keep the
suffix, because `start` and `close` name commands.

**R29. An event (an effect that no state keeps, heard by listeners) is a past participle.**
*Because:* neither source has a separate kind for events. Ours follows DOM and React event naming,
and the tense keeps an event from being mistaken for a command.
*Ours:* `cancelled`, `uploaded`, `composer.attachmentsFocusRequested`, `math.opened`.

### Reading state

**R30. A reader is `<thing>Of(state)`. A predicate is `is<Thing>` or `has<Thing>`. A reader at a
position is `<thing>At(state, pos)`. There are no `get` prefixes.**
*Because:* CodeMirror mixes `getSearchQuery` with `completionStatus` and `searchPanelOpen`, and
Wordgard mixes `collab.getClientID` with `undoDepth`. One form is easier to guess. We can't add
getters to ProseMirror's `EditorState` the way `state.readOnly` is added in Wordgard, so a free
function stands in for the getter.
*Ours:* `modeOf(state)`, `mode.isEditable(state)`, `blockIds.at(state, pos)`.

**R31. An exported plugin key is `<feature>Key`.**
*Because:* CodeMirror's `historyField` and Wordgard's `history.field` name the slot after its
feature. A bare `key` export is anonymous at the import site.
*Ours:* `columnsKey` and `mediaKey`, never `export const key`.

### React

**R32. A hook is `use<Feature>`, with `Use<Feature>Options` and `Use<Feature>` for its result.**
*Because:* React's rule, and our existing convention. No source counterpart.
*Ours:* `useFind(options?): UseFind`.

**R33. Headless parts are PascalCase members of the feature's namespace, and a part's props type is
`<Feature>.<Part>Props`.**
*Because:* Wordgard's namespaced members (`Decoration.Point.widget`, `KeyBinding.Group.Block`), and
Base UI's `Popover.Root`.
*Ours:* `Find.Root`, `Toolbar.Button`, `Find.RootProps`.

### Registry, CSS and data attributes

**R34. A registry item's name is kebab-case and names what it draws. A product name appears only in a
block that imitates one.**
*Because:* CodeMirror and Wordgard CSS classes are kebab-case under one prefix (`cm-content`,
`wg-menubar`). Product names stay out of the library (R17).
*Ours:* `message-composer`, `color-menu`, `block-menu`. Under `blocks/` only: `chatgpt-composer`.

**R35. A CSS token is `--editor-<component>-<property>`, for a size or spacing shadcn/ui has no
variable for, or for a part's color, corner or shadow that a look sets apart from the rest of the
page. Such a token is unset and reads the shadcn/ui variable it stands for: `--editor-popup-radius`
reads `--radius-lg`, so a shadcn theme still reaches every part.**
*Because:* CodeMirror puts every class under `cm-` and Wordgard under `wg-`: one prefix per library,
so nothing leaks into or out of a host. We use variables instead of scoped CSS-in-JS (see
from-codemirror-and-wordgard.md), so the prefix goes on the variable.
*Ours:* `--editor-list-indent`, `--editor-menu-item-height`, `--editor-popup-radius`.

**R36. `data-node="<node name>"` is an element that draws a node, `data-slot="<feature>-<part>"` is a
part, and any other `data-*` is a state or value.**
*Because:* CodeMirror marks state on its classes (`&.cm-focused`), and we put state in attributes so
that Base UI and Tailwind can select it.
*Ours:* `data-node="callout"`, `data-slot="autocomplete-item"`, `data-highlighted`. See
api-conventions.md, `data-*` attributes.

**R37. A word the interface shows is a phrase: its English, said through `phrase(state, english)`
(or `usePhrase()` in React), translated by core's `phrases` facet.**
*Because:* CodeMirror's `EditorState.phrases` and `state.phrase("Find")`: the English at the call site
is the key, so there is no catalogue of tags to keep in step and English needs no setup. The
translation is a facet, as Wordgard's `PhraseSet` is, so it reaches `toDOM`, node views, plugin views
and announcements, not only React. Wordgard's per-feature sets were weighed and not copied: one flat
record of English is what a translator fills in.
*Ours:* `phrases.of({ "Write a caption…": "Légende", "$1 of $2": "$1 sur $2" })`. No `<Feature>Labels`
context and no `labels` option.

### Source shape

**R38. One feature per file. A file over 400 lines is split along its seams. A package's root exports
few top-level names, and parts live in their feature's namespace.**
*Because:* the CodeMirror median is 244 lines, and the Wordgard median is 201 lines. Wordgard's
`editor` entry exports about 16 top-level names.
*Ours:* `check-length` already holds the 400-line limit. R4 moves `headingAttrsOf`, `headingSpec`
and the heading keys into `heading.*`.

**R39. A doc comment's first sentence is the contract, in the present tense. Defaults come next, as
"Defaults to …". Write `/** */`.**
*Because:* Marijn writes `///` and his build turns it into `/** */` in the `.d.ts`. We have no such
step, and TypeScript shows only `/** */` on hover.
*Ours:* `/** Headings, levels 1 to 6. Defaults to 4 levels offered. */`

## Rename table

Every `export (function|const) define*` on `origin/v3`, from
`git grep -oE "export (function|const) define[A-Za-z]*" origin/v3 -- ':!*.json' ':!*.md'`. "Folded"
means it disappears into the named feature (R16). Registry and script entries follow the same rules.

| Now | New | Where | Note |
|---|---|---|---|
| `defineAudio` | `audio()` | scripts/third-party/audio.ts |  |
| `defineAutocomplete` | `autocompletion()` | packages/autocomplete/src/index.ts | R3: noun form, as CodeMirror's |
| `defineAutomergeCursors` | `automergeSync.cursors()` | packages/collaboration/src/automerge.ts | R15 |
| `defineAutomergeSync` | `automergeSync()` | packages/collaboration/src/automerge.ts | Names a library (R17) |
| `defineBaseKeymap` | `baseKeymap()` | packages/extensions/src/base-keymap/index.ts |  |
| `defineBasicExtension` | `basicSetup()` | packages/basic/src/index.ts | R18: no options; copy the array to change it |
| `defineBlockActions` | `blockActions()` | packages/extensions/src/block-actions/index.ts |  |
| `defineBlockHandle` | `blockHandle()` | packages/block-handle/src/index.ts |  |
| `defineBlockIds` | `blockIds()` | packages/block-ids/src/index.ts |  |
| `defineBlockKeys` | `blockKeys()` | packages/extensions/src/block-keys/index.ts |  |
| `defineBlockSelection` | `blockSelection()` | packages/block-selection/src/index.ts |  |
| `defineBlockWidth` | `blockWidth()` | packages/extensions/src/block-width/index.ts |  |
| `defineBlockquote` | `blockquote()` | packages/extensions/src/blockquote/index.ts |  |
| `defineBlockquoteMarkdown` | folded into `blockquote()` | packages/extensions/src/markdown/blockquote.ts |  |
| `defineBold` | `bold()` | packages/extensions/src/bold/index.ts |  |
| `defineBoldMarkdown` | folded into `bold()` | packages/extensions/src/markdown/bold.ts |  |
| `defineBubbleMenu` | `bubbleMenu()` | packages/toolbar/src/index.ts |  |
| `defineCallout` | `callout()` | packages/extensions/src/callout/index.ts |  |
| `defineCalloutMarkdown` | folded into `callout()` | packages/extensions/src/markdown/callout.ts |  |
| `defineCharacterCount` | `characterCount()` | packages/character-count/src/index.ts |  |
| `defineChatGPTMenus` | `chatGPTMenus()` | apps/demo/registry/blocks/chatgpt-composer/chatgpt-menus.tsx | Demo block: product name allowed (R17) |
| `defineChecklist` | `checklist()` | packages/extensions/src/checklist/index.ts |  |
| `defineChecklistMarkdown` | folded into `checklist()` | packages/extensions/src/markdown/checklist.ts |  |
| `defineClickBelow` | `clickBelow()` | packages/extensions/src/click-below/index.ts |  |
| `defineClipboard` | `clipboard()` | packages/extensions/src/clipboard/index.ts |  |
| `defineCode` | `code()` | packages/extensions/src/code/index.ts |  |
| `defineCodeBlock` | `codeBlock()` | packages/code-block/src/index.ts | The spec stays `codeBlockSpec`, later `codeBlock.spec` |
| `defineCodeBlockMarkdown` | folded into `codeBlock()` | packages/code-block/src/markdown/index.ts |  |
| `defineCodeBlockViews` | folded into `codeBlock()` from `/react` | packages/code-block/src/react/index.ts |  |
| `defineCodeHighlights` | `codeHighlights()` | packages/code-highlights/src/index.ts |  |
| `defineCodeMarkdown` | folded into `code()` | packages/extensions/src/markdown/code.ts |  |
| `defineCollaborationCursors` | `collaborationCursors()` | packages/collaboration/src/plugin.ts |  |
| `defineColor` | `color()` | packages/extensions/src/color/index.ts |  |
| `defineColorMarkdown` | folded into `color()` | packages/extensions/src/markdown/color.ts |  |
| `defineColumns` | `columns()` | packages/columns/src/index.ts |  |
| `defineColumnsMarkdown` | folded into `columns()` | packages/columns/src/markdown/index.ts |  |
| `defineCommand` | `Command.define()` | packages/core/src/commands.ts | R6, R9; `.bind(keys)` becomes `.keys(keys)` (R10) |
| `defineCommentComposer` | `commentComposer()` | apps/demo/registry/comment-composer.tsx |  |
| `defineComments` | `comments()` | packages/comments/src/index.ts |  |
| `defineCompartment` | `Compartment.define(name?)` | packages/core/src/compartment.ts | R7 |
| `defineComposer` | `composer()` | packages/composer/src/index.ts |  |
| `defineCompositionSpan` | `compositionSpan()` | packages/extensions/src/composition-span/index.ts |  |
| `defineDateMentionViews` | folded into `dateMentions()` from `mentions/react` | packages/mentions/src/react/view.tsx |  |
| `defineDateMentions` | `dateMentions()` | packages/mentions/src/dates/index.ts |  |
| `defineDoc` | `doc()` | packages/extensions/src/doc/index.ts | Brings the `text` node (R20) |
| `defineDropIndicator` | `dropIndicator()` | packages/extensions/src/drop-indicator/index.ts |  |
| `defineEffect` | `StateEffect.define()` | packages/core/src/effect.ts | R6, R8 |
| `defineEmbed` | `embed()` | packages/embed/src/index.ts |  |
| `defineEmbedMarkdown` | folded into `embed()` | packages/embed/src/markdown/index.ts |  |
| `defineEmbedViews` | folded into `embed()` from `/react` | packages/embed/src/react/index.ts |  |
| `defineEmoji` | `emoji()` | packages/emoji/src/index.ts |  |
| `defineEmojiCompletions` | `emojiCompletions()` | packages/emoji/src/completions.ts |  |
| `defineExtensionsMarkdown` | removed | packages/extensions/src/markdown/index.ts | Each feature carries its own rules (R16) |
| `defineFacet` | `Facet.define()` | packages/core/src/facet.ts | R6 |
| `defineFile` | `file()` | packages/media/src/file.ts | Collision noted (R20) |
| `defineFileBlock` | `fileBlock()` | apps/demo/registry/file-block.tsx |  |
| `defineFileDropHandler` | `fileDropHandler.of(fn)` | packages/extensions/src/files/index.ts | The facet is exported singular; the wrapper goes (R12, R27) |
| `defineFilePasteHandler` | `filePasteHandler.of(fn)` | packages/extensions/src/files/index.ts | Same |
| `defineFileViews` | folded into `file()` from `/react` | packages/media/src/react/file.tsx |  |
| `defineFind` | `find()` | packages/find/src/index.ts | R3: its family is already `Find.Root`, `useFind`, `openFind` |
| `defineFlatList` | `flatList()` | packages/extensions/src/flat-list/index.ts |  |
| `defineFlatListMarkdown` | folded into `flatList()` | packages/extensions/src/markdown/flat-list.ts |  |
| `defineFocusMode` | `focusMode()` | packages/extensions/src/focus-mode/index.ts |  |
| `defineFolding` | `folding()` | packages/extensions/src/toggle-list/fold.ts |  |
| `defineGapCursor` | `gapCursor()` | packages/extensions/src/gap-cursor/index.ts | Wraps prosemirror-gapcursor (R20) |
| `defineHardBreak` | `hardBreak()` | packages/extensions/src/hard-break/index.ts |  |
| `defineHardBreakMarkdown` | folded into `hardBreak()` | packages/extensions/src/markdown/hard-break.ts |  |
| `defineHeading` | `heading()` | packages/extensions/src/heading/index.ts | `headingAttrsOf` later becomes `heading.attrsOf` (R4, R19) |
| `defineHeadingMarkdown` | folded into `heading()` | packages/extensions/src/markdown/heading.ts |  |
| `defineHistory` | `history()` | packages/extensions/src/history/index.ts | Wraps prosemirror-history (R20) |
| `defineHorizontalRule` | `horizontalRule()` | packages/extensions/src/horizontal-rule/index.ts |  |
| `defineHorizontalRuleMarkdown` | folded into `horizontalRule()` | packages/extensions/src/markdown/horizontal-rule.ts |  |
| `defineImage` | `image()` | packages/media/src/image.ts |  |
| `defineImageViews` | folded into `image()` from `/react` | packages/media/src/react/image.tsx |  |
| `defineInactiveSelection` | `inactiveSelection()` | packages/extensions/src/inactive-selection/index.ts |  |
| `defineInputRule` | `inputRule.of(rule)` | packages/core/src/commands.ts | R12: singular, like `schemaElement` |
| `defineInvisibleCharacters` | `invisibleCharacters()` | packages/extensions/src/invisible-characters/index.ts |  |
| `defineItalic` | `italic()` | packages/extensions/src/italic/index.ts |  |
| `defineItalicMarkdown` | folded into `italic()` | packages/extensions/src/markdown/italic.ts |  |
| `defineKeymap` | `keymap.of(keys)` | packages/core/src/builtins.ts | R12, R20 |
| `defineLastColorKey` | `lastColorKey()` | apps/demo/registry/color-menu.tsx |  |
| `defineLink` | `link()` | packages/extensions/src/link/index.ts | Collision noted (R20) |
| `defineLinkLookups` | `linkLookups()` | packages/mentions/src/schema.ts |  |
| `defineLinkMarkdown` | folded into `link()` | packages/extensions/src/markdown/link.ts |  |
| `defineLinkPopover` | `linkPopover()` | packages/link-popover/src/popover.ts |  |
| `defineList` | `list()` | packages/extensions/src/list/index.ts | Collision noted (R20) |
| `defineListMarkdown` | folded into `list()` | packages/extensions/src/markdown/list.ts |  |
| `defineLoroCursors` | `loroCursors()` | packages/collaboration/src/loro.ts |  |
| `defineLoroSync` | `loroSync()` | packages/collaboration/src/loro.ts |  |
| `defineMarkComponents` | `markComponents.of({...})` | packages/react/src/components.tsx | R12: plural, keyed by name |
| `defineMarkdown` | `markdownRule.of({...})` | packages/markdown/src/rules.ts | The facet, in an entry without markdown-it (R16) |
| `defineMarkdownCopy` | `markdownCopy()` | packages/markdown/src/markdown.ts | `markdown()` is `markdownCopy()` with `markdownPaste()` |
| `defineMarkdownMarks` | `markdownMarks()` | packages/extensions/src/markdown-marks/index.ts |  |
| `defineMarkdownPaste` | `markdownPaste()` | packages/markdown/src/markdown.ts |  |
| `defineMarks` | `markSpecs.of({...})` | packages/core/src/builtins.ts | R12, R13 |
| `defineMath` | `math()` | packages/math/src/index.ts |  |
| `defineMathMarkdown` | folded into `math()` | packages/math/src/markdown/index.ts |  |
| `defineMathViews` | folded into `math()` from `/react` | packages/math/src/react/index.ts |  |
| `defineMediaBlock` | `mediaBlock({...})` | packages/media/src/blocks.ts | Makes a feature for one kind of media |
| `defineMediaMarkdown` | folded into `image()`, `video()`, `file()` | packages/media/src/markdown/index.ts |  |
| `defineMediaUpload` | `mediaUpload()` | packages/media/src/uploader.ts |  |
| `defineMentionChips` | `mentionChips()` | apps/demo/registry/mention-chip.tsx |  |
| `defineMentionViews` | folded into `mentions()` from `/react` | packages/mentions/src/react/index.ts |  |
| `defineMentions` | `mentions()` | packages/mentions/src/index.ts |  |
| `defineMentionsMarkdown` | folded into `mentions()` | packages/mentions/src/markdown/index.ts |  |
| `defineMermaid` | `mermaid()` | packages/mermaid/src/index.ts | Names a library (R17) |
| `defineMessage` | `message()` | apps/demo/registry/message-composer-extension.ts |  |
| `defineMessageView` | `messageView()` | apps/demo/registry/message.tsx |  |
| `defineMode` | `mode()` | packages/core/src/mode.ts |  |
| `defineNodeAttr` | `nodeAttr.of({...})` | packages/core/src/builtins.ts | R12: one attribute per input |
| `defineNodeComponents` | `nodeComponents.of({...})` | packages/react/src/components.tsx | R12: plural, keyed by name |
| `defineNodeViews` | `nodeViews.of({...})` | packages/core/src/builtins.ts | R12: plural, keyed by name |
| `defineNodes` | `nodeSpecs.of({...})` | packages/core/src/builtins.ts | R12, R13 |
| `defineNotionPaste` | `blockJSON`, a reader for `clipboard.sourceReaders` | packages/extensions/src/clipboard/block-json/index.ts | Named for the format it reads (R17) |
| `definePage` | `pageSetup()`, named for `basicSetup()` and apart from `@editor-components/page` | apps/demo/registry/page-extensions.ts |  |
| `definePageAttrs` | `pageAttrs()` | packages/page/src/index.ts |  |
| `definePageMarkdown` | folded into `pageAttrs()` and `pageTitle()` | packages/page/src/markdown/index.ts |  |
| `definePageTitle` | `pageTitle()` | packages/page/src/title.ts |  |
| `defineParagraph` | `paragraph()` | packages/extensions/src/paragraph/index.ts |  |
| `defineParagraphMarkdown` | folded into `paragraph()` | packages/extensions/src/markdown/paragraph.ts |  |
| `definePasteAsAttachment` | `pasteAsAttachment()` | packages/composer/src/view.ts | A behaviour preset (R17) |
| `definePlaceholder` | `placeholder()` | packages/extensions/src/placeholder/index.ts |  |
| `definePlugin` | `plugin.of(source)` | packages/core/src/builtins.ts | R12: one input can make several plugins |
| `defineReview` | `review()` | packages/review/src/review.ts |  |
| `defineSelectionSync` | `selectionSync()` | packages/extensions/src/selection-sync/index.ts |  |
| `defineStrike` | `strike()` | packages/extensions/src/strike/index.ts |  |
| `defineStrikeMarkdown` | folded into `strike()` | packages/extensions/src/markdown/strike.ts |  |
| `defineSubscript` | `subscript()` | packages/extensions/src/subscript/index.ts |  |
| `defineSubscriptMarkdown` | folded into `subscript()` | packages/extensions/src/markdown/subscript.ts |  |
| `defineSuggestions` | `suggestions()` | packages/review/src/suggest.ts |  |
| `defineSuperscript` | `superscript()` | packages/extensions/src/superscript/index.ts |  |
| `defineSuperscriptMarkdown` | folded into `superscript()` | packages/extensions/src/markdown/superscript.ts |  |
| `defineTable` | `table()` | packages/table/src/index.ts |  |
| `defineTableMarkdown` | folded into `table()` | packages/table/src/markdown/index.ts |  |
| `defineTableOfContents` | `tableOfContents()` | packages/toc/src/index.ts |  |
| `defineTableOfContentsBlock` | `tableOfContentsBlock()` | apps/demo/registry/table-of-contents.tsx |  |
| `defineTableOfContentsMarkdown` | folded into `tableOfContents()` | packages/toc/src/markdown/index.ts |  |
| `defineTableOfContentsViews` | folded into `tableOfContents()` from `/react` | packages/toc/src/react/index.ts |  |
| `defineTablePreviewViews` | folded into `table()` from `/react` | packages/table/src/react/preview.tsx |  |
| `defineText` | folded into `doc()` | packages/extensions/src/text/index.ts | R20 |
| `defineTextAlign` | `textAlign()` | packages/extensions/src/text-align/index.ts |  |
| `defineToggleHeading` | `collapsibleHeading()` | packages/extensions/src/toggle-heading/index.ts | R3: `toggleHeading` is a command; node name `toggle_heading` stays |
| `defineToggleHeadingMarkdown` | folded into `collapsibleHeading()` | packages/extensions/src/markdown/toggle-heading.ts |  |
| `defineToggleList` | `collapsibleList()` | packages/extensions/src/toggle-list/index.ts | R3: `toggleList` is a command; node names stay |
| `defineToggleListMarkdown` | folded into `collapsibleList()` | packages/extensions/src/markdown/toggle-list.ts |  |
| `defineTrailingNode` | `trailingNode()` | packages/extensions/src/trailing-node/index.ts |  |
| `defineTypography` | `typography()` | packages/extensions/src/typography/index.ts |  |
| `defineUnderline` | `underline()` | packages/extensions/src/underline/index.ts |  |
| `defineUnderlineMarkdown` | folded into `underline()` | packages/extensions/src/markdown/underline.ts |  |
| `defineUploadPresence` | `uploadPresence()` | packages/media/src/presence.ts |  |
| `defineVideo` | `video()` | packages/media/src/video.ts |  |
| `defineVideoViews` | folded into `video()` from `/react` | packages/media/src/react/video.tsx |  |
| `defineWikiPaste` | `wikiPaste()` | scripts/third-party/paste-source.ts |  |
| `defineYjsCursors` | `yjsSync.cursors()` | packages/collaboration/src/yjs.ts | R15 |
| `defineYjsPositions` | `yjsSync.positions()` | packages/collaboration/src/yjs.ts | R15 |
| `defineYjsSync` | `yjsSync()` | packages/collaboration/src/yjs.ts | Names a library (R17) |
| `definedEmojiCompletions` | `emojiCompletionsEnabled` | packages/emoji/src/completions.ts | A boolean facet, not a `define*` (matched by the grep); named like `EditorView.editable` |

Facets renamed by R12, beside the table above: `facets.nodes` becomes `nodeSpecs`,
`facets.marks` becomes `markSpecs`, `facets.keymaps` becomes `keymap`, `facets.inputRules` becomes
`inputRule`, `facets.nodeAttrs` becomes `nodeAttr` and `facets.dispatchFilters` becomes
`dispatchFilter`. `transactionListeners` becomes `transactionListener`, `completionSources`
becomes `completionSource`, `blockTypes` becomes `blockType`, `embedProviders` becomes
`embedProvider`, `positionFinders` becomes `positionFinder`, `sendRules` becomes `sendRule`, `markdownRules` becomes `markdownRule`,
`pasteLinkChoices` becomes `link.pasteChoice`, and `filePasteHandlers` and `fileDropHandlers`
become `filePasteHandler` and `fileDropHandler`. `nodeViews`, `nodeComponents` and `markComponents`
stay plural, because one input holds several things keyed by name. `facets.plugins`
becomes `plugin` and `keptPositions` becomes `keptPosition`: one input is one plugin source and one
list of positions, as one input to `keymap` is one keymap. `scripts/check-api.mjs` fails a facet whose
`name` isn't its binding, or is plural where one input isn't a record (`RECORD_FACETS` in
`scripts/rules.ts`).

The freeze round's renames (R7's required name, R15's namespaces, R22's `remove` and `exit`, R23's
`…At`, R24's adjectives, `Effect` to `StateEffect`, `toc` to `table-of-contents`, the collapsible
and folding entries) are listed in api-freeze.md, "Freeze round 3", and made by
`scripts/rename/freeze.ts`, which an app can run over its own code (`--check` lists what it would
change).

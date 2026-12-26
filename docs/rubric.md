# Rubric: Marijn-quality code underneath

Audits of Editor Components grade against this rubric. It distils how Marijn Haverbeke builds
CodeMirror 6 and Wordgard, read from their source, into 13 weighted criteria. Each criterion has a
10/10 bar with citations, a 6/10 anti-pattern taken from our own code, and a way to measure it.

[naming.md](./naming.md) says what things are called and [api-conventions.md](./api-conventions.md)
says how the API is shaped. This rubric doesn't repeat their rules; it says how to **score** the code
against them. Where a criterion leans on a rule, it names the rule (`R12`).

The bar is **Marijn-quality code underneath and Tiptap-grade ergonomics on top**. The section
[Where we deliberately differ](#where-we-deliberately-differ-and-why) lists what is never a
deduction, and how to grade around it.

## How to read the citations

Citations are `path:line` in the reference copies kept on disk:

| Prefix | Path |
|---|---|
| `cm/` | `/Volumes/870 Evo 1TB/brian/ref/codemirror/` (`state`, `view`, `commands`, `language`, `autocomplete`, `search`, `lint`, `collab`, `lang-markdown`, `basic-setup`) |
| `wg/` | `/Volumes/870 Evo 1TB/brian/ref/wordgard/source/` (Wordgard 0.8 source, tests and demo) |
| `wg-dist/` | `/Volumes/870 Evo 1TB/brian/ref/wordgard/package/dist/` (the published `.d.ts`) |
| `pm-view/` | `/Volumes/870 Evo 1TB/brian/prosemirror-view/` |
| `pm-*/` | `node_modules/prosemirror-*/` in this repo |

Our own citations are `file:line` on `origin/v3` at `900507ec`. Line numbers drift: when one no
longer matches, search for the quoted name.

## Scoring a criterion

- **10**: reads as if Marijn wrote it. A reviewer comparing it with the cited source finds nothing to
  change.
- **9**: one or two local lapses, none of them structural.
- **8**: the model is right, and the lapses are a pattern somewhere in the codebase.
- **6**: the anti-pattern described is present and structural: the model is borrowed, but the
  surface or the internals contradict it.
- **4**: the criterion isn't attempted.

Score in half-points. Each criterion is scored from its measurement first, then adjusted by reading:
a number can open the question, but a person reading the code closes it.

---

## C1. State and data flow (weight 11)

**State is an immutable value, changed only by transactions; facts that aren't the document travel as
typed effects, and only the view and its plugins act on the world.**

**10/10.**

- `EditorState.update(...specs)` returns a `Transaction`; nothing on a state mutates it
  (`cm/state/src/state.ts:91`). Wordgard's state has a private constructor and is made only by
  `create` or by applying a transaction (`wg/src/state/state.ts:54`, `:70`).
- Effects are typed values with their own position mapping, made with `StateEffect.define({ map })`
  (`cm/state/src/transaction.ts:79`, `:93`). Even a screen-reader announcement is an effect that
  the view acts on, not a call: `EditorView.announce` (`cm/view/src/editorview.ts:1190`).
- An invariant is kept inside the transaction that would break it, by a `Correction` that runs as the
  transaction is built (`wg/src/state/correction.ts`), never by a repair dispatched afterwards.

**6/10.**

- `Compartment.reconfigure(state, extension)` returns a new `EditorState`, outside any transaction,
  beside a second path (`swap`) that is a transaction (`packages/core/src/compartment.ts:15`, `:24`).
  CodeMirror has one: `compartment.reconfigure(ext)` is an effect (`cm/state/src/facet.ts:424`).
- Flat-list keeps its plain-item invariant with a repair pass in `appendTransaction` that skips remote
  transactions, so a merge can leave the document broken until the next edit
  (`packages/extensions/src/flat-list/plain.ts:25`).

**Measure.**

- `git grep -n appendTransaction -- 'packages/*/src/**'`. For each, answer: is this *derived* state
  (a trailing node, a block id) or a *repair* of an invariant a command broke? Every repair costs a
  point, down to 6.
- `git grep -nE "reconfigure\(state|new EditorState|EditorState.create" -- 'packages/*/src/**'`: any
  state made outside `createState` or a transaction is a finding.
- Read every `apply(` in a `Plugin`'s `state`: it must be a pure function of `(tr, prev)`. A timer, a
  fetch, a `console` or a DOM read in one is a 2-point deduction.

## C2. Facets and primitives (weight 11)

**Every extension point is a facet; every primitive is made with a static `define` on its type and has
a debugging name; inputs go in through `of`, and derived inputs through `from` and `compute`.**

**10/10.**

- `Facet.define(config)` with `combine`, `compare`, `compareInput`, `static` and `enables`; `of`,
  `compute`, `computeN` and `from` are its only ways in (`cm/state/src/facet.ts:70-111`).
- Wordgard makes every constructor private and every primitive a `define` with a `name`:
  `GardState.Facet.define` (`wg/src/state/state.ts:578`), `GardState.Field.define` (`:350`),
  `GardState.Compartment.define(name?)` (`:912`), each printing as `Compartment:name` (`:937`).
- `combineConfig` **throws** on two different values for one field unless a merge function is given
  (`cm/state/src/config.ts:19`): a conflict is a bug the author sees, not a silent pick.

**6/10.**

- Effects are three interfaces, two private classes and an overloaded `defineEffect`, where
  CodeMirror has two exported classes (`packages/core/src/effect.ts:8-75`; compare
  `cm/state/src/transaction.ts:48-93`).
- Primitives are free `define*` functions returning object literals (`packages/core/src/facet.ts:81`,
  `compartment.ts:32`), and `new ViewPlugin(create)` (`plugin-view.ts:36`) where CodeMirror has
  `ViewPlugin.define`.
- Two ways into one facet: `definePlugin(p)` is `facets.plugins.of(p)` and `defineKeymap(k)` is
  `facets.keymaps.of(k)` (`packages/core/src/builtins.ts:59-69`).
- No `from` or `compute`: derived inputs are functions of `ExtensionContext`, evaluated once at
  configuration, so a facet can't follow a field.
- Our `combineConfig` silently takes the first value (`packages/core/src/facet.ts:23-35`).

**Measure.**

- `git grep -cE "export (function|const) define[A-Z]" -- 'packages/*/src/**'` (today 151): each
  `define*` that is a primitive and not `X.define` costs; each that only calls `.of` is a second way
  in.
- `git grep -nE "new (ViewPlugin|Compartment|EffectKind|Facet)\b"` outside core: should be 0.
- For each primitive type, count interfaces with exactly one implementer (C6 counts them too).
- Is there `facet.from(field)`? If a plugin's state is read into a facet by hand, that is the gap.

## C3. Composition: precedence, compartments and bundles (weight 6)

**Order is precedence then position; a dynamic part is a named compartment changed by one effect; a
bundle is an option-free array you copy to change.**

**10/10.**

- `Prec.highest(ext)` … `Prec.lowest(ext)` wrap an extension in one call (`cm/state/src/facet.ts:389-403`;
  `GardState.prec`, `wg/src/state/state.ts:883`).
- `basicSetup` "does not allow customization": you copy the array (`cm/basic-setup/src/codemirror.ts:45-50`).
  Wordgard's `basicSchema()`, `inlineSchema()` and `fullSchema()` take nothing and nest
  (`wg/src/schema/bundle.ts:33-56`).
- One compartment API: `of`, `reconfigure` (an effect), `get` (`wg/src/state/state.ts:905-930`).

**6/10.**

- `defineBasicExtension(options)` takes 10+ options and three overloads, becoming a second, worse API
  for every feature it holds (`packages/basic/src/index.ts:37`, `:110-117`).
- Precedence is `withPriority(ext, Priority.high)` (`packages/core/src/extension.ts:83`): two names for
  one call.
- A compartment can be changed two ways (`reconfigure` and `swap`) with different powers
  (`packages/core/src/compartment.ts:15-24`).

**Measure.** Count options on every exported `*Setup`/`defineBasic*` (target 0). Count ways to change
a compartment (target 1). Read `withPriority` call sites: is a wrapper `Prec.high(ext)` shorter at
every one?

## C4. Commands (weight 10)

**A command is a value of type `(target) => boolean`, a verb, pure when it can't run, and declines
(`false`) rather than swallowing a key it didn't use.**

**10/10.**

- `type Command = (target: EditorView) => boolean` and `StateCommand = ({state, dispatch}) => boolean`
  (`cm/view/src/extension.ts:16`, `cm/state/src/extension.ts:10`); commands are constants
  (`cm/commands/src/commands.ts:47`).
- Wordgard's `Command.Pure` returns `false | Transaction.Spec`, so purity is in the type and a command
  tests without a view (`wg/src/command/command.ts:44-56`, `wg/src/command/commands.ts:226`).
- ProseMirror's own contract: decide, then build a transaction only `if (dispatch)`
  (`pm-commands/src/commands.ts:548-570`).

**6/10.**

- `outdentList` returns `true` doing nothing at the top level, so Shift-Tab is swallowed rather than
  passed on (`packages/extensions/src/flat-list/commands.ts:71`), and runs the edit inside a
  `try/catch` to answer "can I?" (`:80-84`).
- `StateLike` lets every query take a state or a view (`packages/core/src/commands.ts:14`): two
  target types where CodeMirror has `StateCommand` and `Command`.
- A named command's `.bind(keys)` shadows `Function.prototype.bind` (`packages/core/src/commands.ts:227`;
  naming.md R10).

**Measure.**

- `test/dry-runs.test.ts` must cover every exported command: list exported `Command` values and
  creators, diff against the test's list.
- `git grep -nE "return true;?$" -B3` inside commands: every `return true` must follow a dispatch or
  be the `!dispatch` answer for an edit that would happen.
- `git grep -n "catch" -- '**/commands*.ts'`: a catch in a command is a finding unless it rethrows.

## C5. Naming (weight 8)

**Extensions are nouns, commands are verbs, facets are named for one input, suffixes mean one thing,
and no product names.** The rules are naming.md R1 to R39; this criterion scores how much of the code
obeys them.

**10/10.**

- `history()`, `search()`, `autocompletion()` are nouns; `undo`, `findNext`, `openSearchPanel` are
  verbs; `searchPanelOpen(state)` is a query (`cm/search/src/search.ts:78`, `:388`, `:441`, `:582`).
- `keymap` is singular although one input is an array (`cm/view/src/keymap.ts:132`);
  `schemaElement` is singular although it takes an array (`wg/src/state/state.ts:946`).
- A feature and its parts share one name: `heading()` with `heading.keyBindings`,
  `heading.createOnHash` (`wg/src/schema/block.ts:63-69`).

**6/10.**

- `defineHeading` (`packages/extensions/src/heading/index.ts:31`) and 150 other `define*` exports:
  the rename table in naming.md hasn't landed.
- Plural facets for one-of inputs: `facets.keymaps`, `facets.inputRules`, `facets.dispatchFilters`
  (`packages/core/src/facet.ts:222-228`), `transactionListeners`, `remoteTransactions`,
  `positionFinders`, `historyTransactions` (`packages/core/src/history.ts:15`).

**Measure.**

- `git grep -cE "export (function|const) define[A-Z]"` (target: only `X.define`, so 0).
- List every `defineFacet` result name and apply R12: one input is one thing → singular.
- `node scripts/check-api.mjs` (product names, boolean prefixes, kebab-case values) must pass.
- Spot-check 20 exports against R21–R30 (verbs, `*Of`, `is*`, `*Listener`/`*Handler`).

## C6. Types (weight 8)

**Few generics, classes over one-implementer interfaces, `readonly` data, and types that say what the
value is without a type-level machine.**

**10/10.**

- `Extension` is an untyped union; nothing in it is generic (`cm/state/src/facet.ts:373`).
- Wordgard types a node's one parameter at its definition and infers it:
  `Plot.Type.define("Heading", { defaultParam: 1, validate })` is `Plot.Type<number>`
  (`wg/src/types/schema.ts:26-33`, `wg-dist/types.d.ts:18`); a mark with a value is
  `Mark.Type.define<string>("CodeBlockLanguage", …)` (`wg/src/types/schema.ts:58`).
- Two classes for effects, no interfaces (`cm/state/src/transaction.ts:48`, `:69`); spec types live in
  the primitive's namespace (`GardState.Facet.Spec`, `wg/src/state/state.ts:639`).

**6/10.**

- `Extension<Nodes, Marks>` carries phantom node and mark names (`packages/core/src/extension.ts:40-43`),
  so `Extension<never, never>` is written 175 times.
- One-implementer interfaces: `EffectType`, `SetEffectType`, `Effect` (`packages/core/src/effect.ts:8-26`),
  `Facet` over an object literal (`facet.ts:54`), `Compartment` (`compartment.ts:11`).
- `attrsReader` is ~60 lines of conditional types whose runtime is `node.attrs`
  (`packages/core/src/attrs.ts:7-63`). Typed attrs are kept (see "Where we differ"), but this is the
  cost to grade.

**Measure.**

- `git grep -c "Extension<never, never>"` (today 175; target 0).
- For each exported `interface`, `git grep -n "implements <Name>\|: <Name> = {"`: one implementer and
  no outside implementer expected → a finding.
- Lines of type-only machinery (conditional and mapped types) per package; anything over ~30 needs a
  reason a user feels.
- `node scripts/check-casts.mjs --count`: casts outside named helpers must be 0.

## C7. Module shape and export surface (weight 8)

**One module per concept, sized by cohesion; a small top-level surface with parts in namespaces;
internals marked `@internal` or not exported.**

**10/10.**

- Wordgard's `editor` entry exports 14 names; everything else is a namespace member
  (`wg-dist/editor.d.ts:1970`). `@codemirror/state` exports 39 (`cm/state/src/index.ts`).
- Kernel files are as long as their concept: `cm/view/src/editorview.ts` is 1,250 lines,
  `pm-view/src/input.ts` about 800. Medians are 244 (CodeMirror) and 201 (Wordgard).
- `@internal` hides what must be exported between modules but isn't API: 120 uses in CodeMirror,
  218 in Wordgard (`wg/src/state/state.ts:38-41`).

**6/10.**

- 706 runtime exports across packages, 96 from core (`scripts/count-exports.mjs`), including
  `randomId`, `logWarning`, `changedMapping`, `sequence`, `dispatchTransaction`
  (`packages/core/src/index.ts`).
- One concept spread over many small files, or two in one large file: "blocks" in seven folders,
  lists across nine files, a 1,100-line `upload.ts` holding six concepts. A length lint is a smell
  check, not a budget: `scripts/check-length.mjs` flags a function over 80 lines and a file over
  1,200, the size a kernel file like `editorview.ts` reaches, and nothing shorter.
- Modules that import each other at runtime, or a helper (`src/utils/`) that imports a feature.
- 15 uses of `@internal` in all packages.

**Measure.** `node scripts/count-exports.mjs` (target: core ≤ 45, total ≤ 350; names marked
`@internal` aren't counted, as the published types leave them out). Median and p90 file length,
from `node scripts/check-length.mjs --stats`, which leaves out a file that exists only as one
extension's entry (`/bold`, `/gap-cursor`: an export whose folder holds nothing else), as the
deliberate differences below say. Grade the source by concept, not by entry: an entry file may re-export from a shared module, so
the entry rule doesn't dictate the layout. For a sampled feature, count files a reader must open to
follow one behaviour end to end (target: 1–2). `node scripts/check-imports.mjs` (target: no cycle
among a package's modules, no helper importing a feature). `git grep -c "@internal"`.

## C8. Doc comments (weight 5)

**Each doc comment opens with a one-line contract in the present tense; defaults and conditions come
next; docs are generated from the types.**

**10/10.**

- "Create a history extension with the given configuration." (`cm/commands/src/history.ts:94`);
  "Undo a single group of history events. Returns false if no group was available." (`:129-130`).
- `///` becomes `/** */` in the published `.d.ts` (`wg-dist/schema.d.ts:37-41`), and the reference is
  generated from it (`cm/state/src/README.md:138`, `@combineConfig`).

**6/10.**

- Openings that are noun phrases, not contracts: "A new compartment." (`packages/core/src/compartment.ts:31`).
- Implementation history and comparisons in the API docs: `packages/core/src/plugin-view.ts:16-29`
  (14 lines for one class), and products named in an API doc ("as Google Docs and Notion do",
  `packages/core/src/commands.ts:22-25`).

**Measure.** Comment length is already at par (median 89 characters against CodeMirror's 91 and
Wordgard's 66, counted over every doc block), so don't grade length. Sample 30 exported functions:
the share whose first sentence is a present-tense verb phrase stating what it returns or does
(target ≥ 90%), and the share that mention another product or a past version (target 0).
`apps/site/scripts/props.ts` failing on an undocumented member is the generated-docs half.

## C9. DOM and view (weight 8)

**Reads and writes are separate phases; `update` writes and never reads layout; every listener, timer
and observer has an owner that removes it.**

**10/10.**

- A plugin's `update` "should _not_ read the DOM layout"; reads go through `requestMeasure`
  (`cm/view/src/extension.ts:105-111`, `cm/view/src/editorview.ts:577`). Wordgard's equivalent is
  `scheduleDOMRead`/`scheduleDOMWrite` (`wg/src/editor/editor.ts:374-383`, `:1010-1022`).
- A tooltip measures in one phase and writes in the next (`wg/src/editor/tooltip.ts:229-231`), and
  its `connect`/`disconnect`/`remove` undo each other exactly (`:201-227`).
- `destroy` releases everything, and a throwing plugin can't stop the others
  (`cm/view/src/extension.ts:250`, `pm-view/src/index.ts:449-460`).

**6/10.**

- Find reads layout synchronously from a transaction listener (`reveal`, three
  `getBoundingClientRect`/`getComputedStyle` calls) (`packages/find/src/plugin.ts:117-121`, `:152`).
- A `setTimeout` nothing owns (`packages/block-handle/src/index.ts:167`).
- `ViewPlugin` destroys a microtask late to tell a reconfigure from a destroy
  (`packages/core/src/plugin-view.ts:56`): a workaround Marijn would solve with an identity check.
  (`table/src/view.ts:119-137`, which reads in a frame and writes after, is the 10/10 version.)

**Measure.**

- `git grep -nE "getBoundingClientRect|offsetHeight|getComputedStyle|coordsAtPos" -- 'packages/*/src/**' ':!**/react/**'`
  (27 today): for each, is it inside a `requestAnimationFrame` (or an event handler), and is no
  style written before it in the same task?
- `git grep -n "addEventListener"` per file against `removeEventListener`, and every
  `setTimeout`/`requestAnimationFrame` against a `clear`/`cancel` in a `destroy`.
- `node scripts/check-per-view.mjs` must pass.

## C10. Phrases, accessibility and direction (weight 6)

**Every word the editor shows comes from a translatable phrase set on the state; ARIA and
announcements are part of the core; motion keys follow text direction.**

**10/10.**

- `EditorState.phrases` and `state.phrase()` (`cm/state/src/state.ts:309`, `:324`); the search panel
  labels every control through it (`cm/search/src/search.ts:643-704`). Wordgard's typed
  `PhraseSet.define`, `ref` and `translate` (`wg/src/phrases/phraseset.ts:23-72`).
- A live region for announcements (`cm/view/src/editorview.ts:188`, `:1184-1190`).
- `cursorCharLeft` is backward in right-to-left text (`cm/commands/src/commands.ts:45-47`);
  `textDirectionAt` per line (`cm/view/src/editorview.ts:812`); Wordgard's `textLTR` facet and
  `Direction` mark (`wg/src/state/state.ts:975`, `wg/src/types/schema.ts:298`).

**6/10.**

- English in the ProseMirror layer: "Big section heading." (`packages/extensions/src/heading/index.ts:27`),
  `title: "Code"` (`packages/code-block/src/index.ts:196`).
- Ten React-only `*Labels` contexts (`packages/find/src/react/labels.ts:35` and nine more) that node
  views, `toDOM` and announcements can't reach.
- Left and right arrows bound without regard to direction (`packages/autocomplete/src/keys.ts:47-48`,
  `:65-66`).

**Measure.** `git grep -n "createContext<Partial<.*Labels"` (target 0 once a phrase set exists).
`git grep -nE "title: \"[A-Z]|aria-label\", \"[A-Z]"` outside `/react` (target 0). Every
`ArrowLeft`/`ArrowRight` binding: does it flip in RTL? Is every interactive part reachable by keyboard
with a name (axe in the e2e suite)?

## C11. Collaboration and history hooks (weight 8)

**Remote edits and undo are marked by annotations every plugin can read; history is a feature with a
namespace of hooks; nothing overloads another plugin's metadata.**

**10/10.**

- `Transaction.remote` and `Transaction.addToHistory` are annotations (`cm/state/src/transaction.ts:281-287`),
  and `collab` sets both on what it receives (`cm/collab/src/collab.ts:128-129`).
- `collab()` with its functions beside it: `receiveUpdates`, `sendableUpdates`, `getSyncedVersion`,
  `rebaseUpdates` (`cm/collab/src/collab.ts:79-165`); Wordgard puts them in the namespace
  (`collab.receive`, `collab.hasUnsentUpdate`; `wg/src/collab/collab.ts:85-246`).
- `history.field`, `history.isolate` and `history.invertedEffects` (`wg/src/history/history.ts:125-144`).

**6/10.**

- Undo groups are smuggled into prosemirror-history's IME `composition` meta as `-2 - group`
  (`packages/core/src/history.ts:66`).
- History hooks are free functions (`skipHistory`, `setUndoGroup`, `historyTransactions`) rather than
  members of `history` (`packages/core/src/history.ts:15-58`).

What already scores well here: api-conventions.md's "Remote edits" contract, `isRemoteTransaction`,
`keptPosition`, and two-peer tests through `test-utils`.

**Measure.** `git grep -n "\"composition\"\|setMeta(\"" -- 'packages/*/src/**'`: every string meta must
be one upstream reads, used as upstream means it. Every `appendTransaction` and `filterTransaction`
must call `isRemoteTransaction` (api-conventions.md, Remote edits 1 and 3). Every plugin that writes
the document has a two-peer test.

## C12. Tests (weight 6)

**Small tests named for one behaviour, built from document builders, each asserting one outcome.**

**10/10.**

- `it("inserts a paragraph node", () => test(doc(p("a"), 0, p("b")), runEnter, doc(p("a"), p(0), p("b"))))`
  (`wg/test/test-commands.ts:275-277`).
- `it("sorts extensions by priority")`, `it("survives reconfiguration")` (`cm/state/test/test-facet.ts:34`, `:109`).
  Median test name: 41 characters (Wordgard), 42 (CodeMirror).

**6/10.**

- Names that are specifications: "while a named list is open the text points into it and stays a
  textbox, and the editor's live region says the count, then the option the highlight rests on"
  (`packages/autocomplete/test/autocomplete.test.ts:297`). Median name is 88 characters, and 101
  are over 120.
- Product names in test names (10), which ties a behaviour test to someone else's app.

**Measure.** Median and p90 test-name length
(`git ls-files 'packages/**/*.test.*' | xargs grep -hoE '^\s*(it|test)\("[^"]*"'`); target median
≤ 60. Count tests with more than one `expect` on unrelated outcomes in a sample of 30. Fuzz and
property tests (`test/fuzz`) count in favour.

## C13. Errors (weight 5)

**Throw at the boundary where a caller made a mistake, with the standard class that says what kind
(`RangeError` for a position or value out of range) and a message that names the value.**

**10/10.**

- `` throw new RangeError(`Invalid position ${pos} in document of length ${this.length}`) ``
  (`cm/state/src/text.ts:40`); `` `Invalid change range ${from} to ${to} (in doc of length ${length})` ``
  (`cm/state/src/change.ts:334`).
- Wordgard adds two subclasses only where the kind matters to a caller: `SchemaError` and
  `ValidationError` (`wg/src/doc/error.ts:1-6`); positions stay `RangeError` (`wg/src/state/state.ts:126`).

**6/10.**

- A `catch` that turns an exception into "can't run" (`packages/extensions/src/flat-list/commands.ts:80-84`).
- A configuration conflict resolved silently (`packages/core/src/facet.ts:23-35`), where CodeMirror
  throws.

**Measure.** `node scripts/check-diagnostics.mjs` must pass. Sample 15 `editorError` calls: is the
`kind` right, and does the message include the offending value? `git grep -n "catch {" -- 'packages/*/src/**'`:
each must say in a comment what it expects to catch.

---

## Where we deliberately differ, and why

These are choices, not lapses. Grade the internals under them; never deduct for the choice itself.

| Choice | Why | How to grade it |
|---|---|---|
| **Friendly noun features** (`heading()`, `codeBlock()`, `mentions({...})`) where Wordgard writes `GardState.schemaElement.of(Heading)` | Tiptap-grade ergonomics: one call per feature. | Not a deduction. Deduct under C2 and C7 if the feature isn't a thin `union` of facet `of` calls, or if its parts (keys, rules, spec) aren't reachable one by one as `heading.keys`, `heading.spec` (naming.md R4). |
| **Behaviour presets** (`sendOnEnter()`, `leaveCodeOnTripleEnter()`) | A named behaviour is easier to find than a key array. | Not a deduction if each is one line over a public primitive (`sendMessage.keys([...])`). Deduct under C2 if a preset holds logic that the primitive can't express, or if there are two names for one behaviour. |
| **Typed attrs without casts** (`heading.attrsOf(node).level: number`) | ProseMirror's `attrs` is `any`; Wordgard's typed parameter isn't available to us. | Not a deduction. Grade the cost under C6: the type machinery lives in one file, has no runtime, adds no generic parameter to `Extension`, and each reader is a member of its feature. |
| **ProseMirror's model** (`NodeSpec`, `attrs`, `Plugin`, `EditorView`) instead of Wordgard's plots and tiles | We build on ProseMirror. | Never deduct for not having Wordgard's document model, decorations or DOM layer. Do deduct for re-wrapping a ProseMirror concept under a second name (naming.md R13). |
| **The React and shadcn layer** (`/react` entries, headless parts, the registry) | People copy and restyle components. | Outside this rubric: graded by the shadcn audit. Here, deduct only if it leaks down: a root entry imports React, or core gains API only a React part uses. |
| **Diagnostic codes** (`editorError("core/not-in-schema", …, { kind: RangeError })`) | A test or an error boundary switches on a code, not on words. | Not a deduction: it is `RangeError` plus a `code`. Grade C13 on the kind and the message as Marijn would. |
| **`Options`, not `Config`**, and `/** */`, not `///` | One word across the codebase; TypeScript shows only `/** */` on hover without a build step. | Never a deduction. |
| **One import path per extension** (`@editor-components/extensions/bold`, `/gap-cursor`, `/doc`) where CodeMirror groups a concept in one module (`@codemirror/commands`) | Each path tree-shakes to its feature, and it is the import people expect from Tiptap (`@tiptap/extension-bold`). | Not a deduction. C7's median and p90 file length leave out a file that exists only as one extension's entry (`check-length.mjs --stats`). Deduct under C7 if a feature spreads over several files a reader must open, or if two entries export one name. |
| **More lints than Marijn** (`check-*` scripts) | They keep rules from drifting across 30 packages. | Never a deduction, but a lint that forces a worse shape (a file budget that splits a concept) is graded by the shape it forces (C7). |

---

## Scoring sheet

| # | Criterion | Weight |
|---|---|---|
| C1 | State and data flow | 11 |
| C2 | Facets and primitives | 11 |
| C3 | Composition: precedence, compartments, bundles | 6 |
| C4 | Commands | 10 |
| C5 | Naming | 8 |
| C6 | Types | 8 |
| C7 | Module shape and export surface | 8 |
| C8 | Doc comments | 5 |
| C9 | DOM and view | 8 |
| C10 | Phrases, accessibility, direction | 6 |
| C11 | Collaboration and history hooks | 8 |
| C12 | Tests | 6 |
| C13 | Errors | 5 |
| | **Total** | **100** |

**Overall = Σ (score × weight) / 100**, to one decimal.

**The target is 9.8.** That needs roughly every criterion at 9.5 or above. Two more conditions:
no criterion below 9.0, and every 6/10 example cited above fixed or shown to be wrong. An audit
reports the overall score, each criterion's score with its one biggest gap, and the measurements it
ran, so the next audit can rerun them.

### First scoring: `origin/v3` at `900507ec`

| # | Score | Biggest gap |
|---|---|---|
| C1 | 7.5 | `Compartment.reconfigure(state, ext)` changes configuration outside a transaction; flat-list repairs an invariant in `appendTransaction`. |
| C2 | 6.0 | Primitives are free `define*` functions over interfaces, with two ways into the built-in facets and no `from`/`compute`. |
| C3 | 6.5 | `defineBasicExtension` takes options and overloads instead of being a copyable array. |
| C4 | 8.0 | `outdentList` returns `true` without acting, and catches to answer "can I?". |
| C5 | 5.5 | The rename table hasn't landed: 151 `define*` exports, and plural facets for one-of inputs. |
| C6 | 6.5 | The phantom `Extension<Nodes, Marks>` (175 `Extension<never, never>`) and one-implementer interfaces. |
| C7 | 5.5 | 706 runtime exports (core 96) and a 67-line median file forced by the 400-line budget; 15 `@internal`. |
| C8 | 7.5 | Openings that name a thing rather than state a contract; history and product comparisons in API docs. |
| C9 | 7.5 | Find's `reveal` reads layout synchronously from a transaction listener; an unowned `setTimeout`. |
| C10 | 5.5 | No phrase set: English in extensions, ten React-only `*Labels` contexts, and arrows that ignore RTL. |
| C11 | 8.0 | Undo groups encoded in prosemirror-history's `composition` meta. |
| C12 | 7.0 | Test names are specifications (median 88 characters against 41). |
| C13 | 9.0 | One catch-all in a command, and a silent config conflict. |

**Overall: 6.9.** The three biggest gaps by weighted distance to 9.8 are naming and the extension
primitives (C5 and C2: land the rename table, `X.define`, singular facets), the export surface and
file shape (C7), and the missing phrase set (C10).

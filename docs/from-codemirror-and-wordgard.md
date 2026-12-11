# What we took from CodeMirror 6 and Wordgard

Marijn Haverbeke built ProseMirror, then CodeMirror 6, then Wordgard. His notes on [migrating from ProseMirror](https://wordgard.net/docs/prosemirror/) list what he would change. We stay on ProseMirror, so `@editor-components/core` takes the ideas that work as a layer over it and leaves out the ones that need a new document model. This note says which is which.

## In core

- **Facets.** From CodeMirror's `Facet.define`. `defineFacet<Input, Output>({ combine, compare, enables, name, static })` returns a facet with `of(value)` and `derive(state => value)`; `facetValue(state, facet)` reads it, as `state.facet(f)` does. `resolve` gathers every input, in priority order, into one plugin per configuration. Everything an extension is made of (nodes, marks, plugins, keys, input rules, node views) is an input to a built-in static facet, and the `define*` functions are shorthand for their `of`. A package declares its own extension points the same way: `completionSources`, `mediaBlocks`, `remoteTransactions`.
- **Tracked derive.** As Wordgard's `derive`: a derived input notes what it reads through the state (the document, the selection, stored marks, a plugin's state, other facets) and isn't read again for a transaction that changed none of it. No dependency list, as CodeMirror's `compute` has.
- **Static facets.** `static: true` facets take only `of`, and plugins read them while they are made, with `ctx.facet(f)`.
- **Named commands.** From Wordgard's `Command.handler`. `defineCommand({ name, keys, fallback })` returns a ProseMirror `Command` with `.handler(fn)`; the handlers run in priority order until one applies. Core has `enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent`, bound once at low priority. No package binds Enter, Backspace, Delete, Tab or Shift+Tab itself, so a toolbar button or a phone's return key runs the same chain the key does. A plugin's `handleKeyDown` or a keymap above low priority (an open menu) still runs first.
- **Typed effects.** From CodeMirror's `StateEffect`. `defineEffect<T>()` gives a type whose `of(value)` makes an effect; `addEffects(tr, ...)` adds effects to a transaction, and `effectsIn`, `effectsOf` and `hasEffect` read them, with `effectOf` (last wins) only for a kind declared `{ set: true }`. Every package's plugin state takes its changes this way rather than through `setMeta` shapes of its own. `remote.of(true)` marks another peer's edit, as CodeMirror's `Transaction.remote` annotation does.
- **Compartments.** From CodeMirror's `Compartment`. `defineCompartment()` gives `of(extension)`, `reconfigure(state, extension)` and `get(state)`, so the part that changes (editing on and off, a placeholder, an emoji set) is swapped without rebuilding the rest. React has `useCompartment`.
- **Modes.** CodeMirror's `readOnly` facet and `transactionFilter`, for a shared document's access levels. `defineMode("edit" | "suggest" | "comment" | "view")` is a static facet in a compartment (`setMode(state, mode)` swaps it), enforced by one `filterTransaction` that lets remote transactions and `allowDocChange` through; `facets.dispatchFilters` lets an extension dispatch another transaction in place of one, which is how the suggest mode records edits as suggestions.
- **Opaque, typed extensions.** An extension is a value whose structure is core's own. Its type carries its node and mark names, so `resolve(...).schema` is a typed `Schema<Nodes, Marks>`.
- **Plugin views do the side effects.** As CodeMirror's completion plugin: autocomplete's state holds only data, and its plugin view asks the sources. Applying a transaction, a dry run included, does nothing else.

## Not yet

These would help, and wait until something needs them:

- **Transaction specs and `userEvent`.** CodeMirror's `state.update({ changes, selection, effects, userEvent })` builds a whole transaction from positions in the document before it, and `userEvent` (`"input.type"`, `"delete.backward"`, `"input.paste"`) says what a person did. Autocomplete and the trailing node still tell typing from the steps.
- **View updates that carry the transactions.** CodeMirror's `ViewUpdate` has the transactions since the last update and flags such as `docChanged` and `focusChanged`; a ProseMirror plugin view gets only the previous state.
- **Effects that map themselves.** `defineEffect<T>({ map })`, so an effect holding a position follows the transaction it rides on.
- **Key binding objects.** `{ key, mac, run, shift, preventDefault }`, so the `Mod-` and `Shift-` variants of a key live in one entry.
- **`shape` for simple nodes**, which writes `parseDOM` and `toDOM` from one description, as Wordgard's does.
- **A match decorator.** `defineMatchDecorations({ regexp, decoration })` for hashtags and links in code. Find uses prosemirror-search's highlights.

## Not taking

- **Wordgard's document model:** plots, leaves, tokens, one parameter per node, and corrections in place of content expressions. It is a different engine, and every package here is written against ProseMirror's model.
- **Async, batched DOM updates and a custom-drawn cursor.** Both belong to the view, and ProseMirror's view is synchronous.
- **`EditorView.theme` and scoped CSS-in-JS.** Styling is CSS variables and component tokens, which an app's own theme can set; a generated scope class would fight that.
- **Tooltips and panels as facets.** They are React parts on Base UI, positioned by an anchor, which keeps focus and accessibility in one place.

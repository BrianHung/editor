# What we took from CodeMirror 6 and Wordgard

Marijn Haverbeke built ProseMirror, then CodeMirror 6, then Wordgard. His notes on [migrating from ProseMirror](https://wordgard.net/docs/prosemirror/) list what he would change. We stay on ProseMirror, so `@editor-components/core` takes the ideas that work as a layer over it and leaves out the ones that need a new document model. This note says which is which.

## In core

- **Facets.** From CodeMirror's `Facet.define`. `Facet.define<Input, Output>({ combine, enables, name })` returns a facet with `of(value)`; `facet.get(state)` reads it, as `state.facet(f)` does, and `facet.compute([dep], (ctx) => …)` adds an input computed from other facets, as CodeMirror's `compute`. `resolveExtension` gathers every input, in precedence order (`Prec`, as CodeMirror's), once per configuration. Everything an extension is made of (nodes, marks, plugins, keys, input rules, node views) is an input to a built-in facet, added with its `of`: `nodeSpecs.of`, `plugin.of`, `keymap.of`, `inputRule.of`. A feature (`heading()`) is a function returning a union of them, a bare noun as CodeMirror's `history()` and Wordgard's `heading()`. A package declares its own extension points the same way: `completionSource`, `mediaBlockFacet`, `remoteTransaction`. A facet's `combine` and `enables` are internal, as CodeMirror's are: a facet shows how to add to it, not how it combines.
- **Named commands.** From Wordgard's `Command.handler`. `Command.define({ name, keys, fallback })` returns a ProseMirror `Command` with `.handler.of(fn)`; the handlers run in precedence order until one applies. Core has `enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent`, bound once at `Prec.low`. No package binds Enter, Backspace, Delete, Tab or Shift+Tab itself, so a toolbar button or a phone's return key runs the same chain the key does. A plugin's `handleKeyDown` or a keymap above `Prec.low` (an open menu) still runs first.
- **Typed effects.** From CodeMirror's `StateEffect`. `StateEffect.define<T>({ name })` gives a type whose `of(value)` makes an effect; `StateEffect.add(tr, ...)` adds effects to a transaction, and `StateEffect.valuesOf(tr, type)` reads one kind's values, in order. Every package's plugin state takes its changes this way rather than through `setMeta` shapes of its own. `remoteEffect.of(true)` marks another peer's edit, as CodeMirror's `Transaction.remote` annotation does.
- **Compartments.** From CodeMirror's `Compartment`. `Compartment.define(name)` gives `of(extension)`, `get(state)` and `reconfigure(extension)`, an effect, so the part that changes (editing on and off, a placeholder, an emoji set) is replaced in a transaction without rebuilding the rest. React has `useCompartment`.
- **Modes.** CodeMirror's `readOnly` facet and `transactionFilter`, for a shared document's access levels. `mode({ mode: "edit" | "suggest" | "comment" | "view" })` is a facet in a compartment (the `mode.set(mode)` command swaps it), enforced by one `filterTransaction` that lets remote transactions and `mode.allowDocChange(tr)` through (`mode.markDirect(tr)` keeps an edit from being recorded as a suggestion); the suggest mode records an edit as suggestions, as CodeMirror's `transactionFilter` replaces a transaction in `state.update`. ProseMirror's `state.apply` can't replace one, and appending the record after the edit would carry a plugin's positions through the edit, so the record is made before apply, by `correctTransaction`, which every dispatch runs, and the guard refuses the edit as typed.
- **Opaque extensions.** An extension is a value whose structure is core's own, as CodeMirror's `Extension`: one type, with no node or mark names in it.
- **Plugin views do the side effects.** As CodeMirror's completion plugin: autocomplete's state holds only data, and its plugin view asks the sources. Applying a transaction, a dry run included, does nothing else.

## Not yet

These would help, and wait until something needs them:

- **Transaction specs and `userEvent`.** CodeMirror's `state.update({ changes, selection, effects, userEvent })` builds a whole transaction from positions in the document before it, and `userEvent` (`"input.type"`, `"delete.backward"`, `"input.paste"`) says what a person did. Autocomplete and the trailing node still tell typing from the steps.
- **View updates that carry the transactions.** CodeMirror's `ViewUpdate` has the transactions since the last update and flags such as `docChanged` and `focusChanged`; a ProseMirror plugin view gets only the previous state.
- **Effects that map themselves.** `StateEffect.define<T>({ name, map })`, so an effect holding a position follows the transaction it rides on.
- **Key binding objects.** `{ key, mac, run, shift, preventDefault }`, so the `Mod-` and `Shift-` variants of a key live in one entry.
- **`shape` for simple nodes**, which writes `parseDOM` and `toDOM` from one description, as Wordgard's does.
- **A match decorator.** `matchDecorations({ regexp, decoration })` for hashtags and links in code. Find uses prosemirror-search's highlights.

## Not taking

- **Wordgard's document model:** plots, leaves, tokens, one parameter per node, and corrections in place of content expressions. It is a different engine, and every package here is written against ProseMirror's model.
- **Async, batched DOM updates and a custom-drawn cursor.** Both belong to the view, and ProseMirror's view is synchronous.
- **`EditorView.theme` and scoped CSS-in-JS.** Styling is CSS variables and component tokens, which an app's own theme can set; a generated scope class would fight that.
- **Tooltips and panels as facets.** They are React parts on Base UI, positioned by an anchor, which keeps focus and accessibility in one place.

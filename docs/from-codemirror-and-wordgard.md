# What to take from CodeMirror 6 and Wordgard

Marijn Haverbeke built ProseMirror, then CodeMirror 6, then Wordgard. His notes on [migrating from ProseMirror](https://wordgard.net/docs/prosemirror/) list what he would change. We stay on ProseMirror, so this note keeps the ideas that work as a layer over it in `@editor-components/core`. It leaves out the ones that need a new document model.

## What landed

Items 1 and 2 are in `@editor-components/core`, and autocomplete is their first user.

- **Facets.** `defineFacet<Input, Output>({ combine, compare, enables, name })` returns a facet with `of(value)` and `derive(state => value)`, and `facetValue(state, facet)` reads it. `resolve` gathers every input, in priority order, into one plugin per configuration. Static outputs are computed when that plugin is made. Derived inputs are read again on each transaction, and an output that `compare`s equal keeps the old value. A new configuration gets a new plugin, so `state.reconfigure` starts its values afresh. `enables` adds its extension once, because `flatten` now keeps one copy of a part that appears more than once, at its highest place. `from(field)` waits for state fields (item 3).
- **Named commands.** `defineCommand(name, { keys, fallback })` returns a ProseMirror `Command` with `.handler(fn)`, and `handle(command, fn)` does the same. Core has `enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent`. Their keys are bound once, at low priority, when any handler is added. Lists, to-dos, code blocks, block keys, history's undo of an input rule, mentions and the base keymap now add handlers instead of binding Enter, Backspace, Delete, Tab and Shift+Tab, and keep their priorities. Mod-Enter and Shift-Enter stay plain keymaps. `undo` and `redo` aren't named commands yet.
- **Autocomplete.** `completionSources.of(source)` adds a source and turns autocomplete on. `autocompleteConfig.of({ activateOnTyping, closeOnBlur })` sets options, and the highest one that sets an option wins. `defineAutocomplete({ sources, ... })` is the union of those.
- **Pieces.** The internal union of extension pieces is now called `Part`, which frees the name `Facet`. `prec.high(extension)` is short for `withPriority(extension, Priority.high)`.

A second pass took the best of ProseKit and Tiptap as well, and kept core thin:

- **One mechanism.** Every part is a facet input. Nodes, marks, plugins, keys, input rules and node views are inputs to built-in static facets, and the `define*` functions are shorthand for their `of`. `resolve` has one loop over facets rather than one case per kind of part. (ProseKit's facet tree, reduced to CodeMirror's flat one.)
- **Tracked derive.** `derive` notes what it reads through the state (document, selection, stored marks, plugin state by key, other facets) and skips transactions that changed none of it, as Wordgard's `derive` does, with no dependency list as in CodeMirror's `compute`.
- **Static facets.** `static: true` facets take only `of` and are read while plugins are made, with `ctx.facet(f)`.
- **Compartments.** Item 6, as below. `defineCompartment()` gives `of`, `reconfigure(state, extension)` and `get(state)`. React has `useCompartment`.
- **Types.** An extension's type carries its node and mark names, so `resolve(...).schema` is a typed `Schema<Nodes, Marks>`. (ProseKit's typed extensions, without its typed command registry: commands stay ProseMirror `Command`s.)

What changed in behaviour: the handlers for those keys run where the low-priority keymap is. A plugin's `handleKeyDown` or a keymap above low priority (an open menu, a table's Tab, an equation's Enter) therefore still runs before every handler, even a handler at the highest priority. That is why Notion's quote no longer has to check for an open menu.

## Where we were

`core` already has the idea of an extension as a tree. `union` nests extensions, `withPriority` sets precedence, and a facet in a higher priority comes first. That much matches CodeMirror's `Extension` and `Prec`.

The difference is that our facet kinds are a closed list: node, mark, nodeAttr, plugin, keymap, inputRule, nodeView and component. A package can add to those lists, but it can't define an extension point of its own. Everything else goes through ProseMirror plugins and their props. That costs us in two places:

- **Keys fight.** Enter, Backspace and Tab are each bound in several packages (lists, checklists, code blocks, history, mentions, block keys, the base keymap), and which runs first depends on keymap priority. A command that must not run while a menu is open checks `openTrigger(state)` itself, as Notion's quote does.
- **Plugin state is passed by hand.** 13 packages talk to their plugins through `tr.setMeta(key, {...})` with an ad hoc shape. Nothing maps it through changes, and nothing types it.

## Worth taking, in order

### 1. Facets anyone can define

This comes from CodeMirror's `Facet.define`, `of`, `compute` and `from`. A package declares an extension point, and other extensions add values to it:

```ts
export const completionSources = defineFacet<CompletionSource>();
// in @editor-components/mentions
union(defineMentions(), completionSources.of(mentionSource));
// read where it is needed
const sources = facetValue(state, completionSources);
```

The value lives in the state, so it is read with the state and not through a plugin's props. `combine` turns the inputs into one value, such as merged options or the first one by priority.

What it replaces:
- `defineAutocomplete({ sources: [...] })`: slash, mentions and emoji each add their own source.
- Slash items, mention kinds, menu items and toolbar buttons that are passed down as props now.
- `defineTrigger({ chars })`, which a page has to know about in full.

How to build it: resolving the extension tree gathers each facet's inputs into one plugin, whose state holds the combined values by facet. A computed input (`compute(["doc"], get)`) runs again only when what it depends on changes.

### 2. Named commands that extensions extend

This comes from Wordgard's `Command.handler(command, handler)`, which recognises a command by its function's identity. A built-in command such as `enter`, `backspace` or `tab` is one value. Extensions add handlers to it, and the handlers run by priority until one applies. Keys bind to the command, not to a list of handlers:

```ts
export const enter = defineCommand("enter");
// autocomplete, at high priority: Enter picks the highlighted option while the list is open
enter.handler((state, dispatch) => acceptIfOpen(state, dispatch));
// a quote: Enter at the end of its last line leaves it
enter.handler(leaveQuote);
```

The autocomplete's handler runs first while the menu is open, so a block command never needs to check for it. Calling `enter` from code (a toolbar, a mobile return key) runs the same chain that the key does. The same works for `insertLineBreak`, `deleteBackward`, `indent` and `selectAll`.

### 3. Typed effects and state fields

This comes from CodeMirror's `StateEffect.define<T>({ map })` and `StateField.define({ create, update, provide })`:

```ts
const setDismissed = defineEffect<number>({ map: (pos, mapping) => mapping.map(pos) });
const dismissed = defineField<number | null>({
  create: () => null,
  update: (value, tr) => effectOf(tr, setDismissed) ?? (value === null ? null : tr.mapping.map(value)),
});
view.dispatch(withEffects(state.tr, setDismissed.of(from)));
```

This replaces the `setMeta` shapes in those 13 packages. Effects are typed, an effect that holds a position maps itself, and a field can `provide` facet values, for example decorations. It is a thin layer over a plugin's state and its meta.

### 4. Transaction specs and `userEvent`

This comes from CodeMirror's `state.update({ changes, selection, effects, userEvent, scrollIntoView })`:

- One object builds a whole transaction.
- Every position in it refers to the document before the change, so callers don't offset by hand.
- `userEvent` (`"input.type"`, `"delete.backward"`, `"input.paste"`, `"undo"`) says what a person did.

Autocomplete currently guesses typing from the steps (`changeKind`), and the trigger, trailing-node and history code guesses the same way. They would all read `tr.isUserEvent("input.type")` instead. ProseMirror sets `uiEvent` for paste, cut and drop only. A small input plugin can label typing, deleting and composing.

### 5. View plugins that see the transactions

Marijn calls it a mistake that a ProseMirror plugin view gets only the previous state. CodeMirror's `ViewUpdate` has:

- `transactions` and `startState`;
- the flags `docChanged`, `selectionSet` and `focusChanged`.

`defineViewPlugin({ update(u) })` would keep a list of the transactions since the last view update and hand it over. With it, the abort logic in autocomplete's plugin view and the block handle's update after a move or drop get simpler. React hooks could also re-render only on the update kinds they care about.

### 6. Compartments

This comes from CodeMirror's `Compartment.of` and `reconfigure`. We can already reconfigure by resolving again and calling `state.reconfigure`. A compartment names the part that changes:

```ts
const readOnly = defineCompartment();
union(page, readOnly.of(editable(true)));
view.updateState(readOnly.reconfigure(view.state, editable(false)));
```

That covers turning editing on and off, the placeholder, collaboration and the emoji set, without the caller rebuilding the whole extension.

### 7. Smaller things

- **Key binding objects.** `{ key, mac, run, shift, preventDefault }` beside `defineKeymap({ ... })`, so `Mod-` and `Shift-` variants live in one entry.
- **`shape` for simple nodes.** `defineNode("callout", { content: "block+", shape: { element: "aside", class: "callout" } })` writes `parseDOM` and `toDOM` from a single description, as Wordgard's `shape` does.
- **A match decorator.** `defineMatchDecorations({ regexp, decoration })` for find highlights, hashtags and links in code. Find has its own version today.

## Not taking

- **Wordgard's document model:** plots, leaves, tokens, one parameter per node, and corrections in place of content expressions. It is a different engine. Our CRDT seam and everything built on it assume ProseMirror's model.
- **Async, batched DOM updates and a custom-drawn cursor.** Both belong to the view, and ProseMirror's view is synchronous.
- **`EditorView.theme` and scoped CSS-in-JS.** Our look is CSS variables and tokens that shadcn, StyleX and the MCP Apps host can all set. A generated scope class would fight that.
- **Tooltips and panels as facets.** Ours are React parts on Base UI, positioned by `anchor`, which keeps focus and accessibility in one place.

## Order of work

1 and 2 together, since autocomplete is the first user of both. Then 3, moving packages over one at a time. 4 and 5 go with the autocomplete migration. 6 and 7 come when something needs them. Every step keeps `definePlugin` and `defineKeymap` working, so nothing has to move at once.

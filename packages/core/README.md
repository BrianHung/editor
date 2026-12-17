# @editor-components/core

Extensions for ProseMirror, and helpers over its state and view, with no UI.

Core is a light layer over ProseMirror and never hides it: `EditorState`, `EditorView`, `Transaction`, `Plugin`, `Schema` and `Node` are ProseMirror's own, and every helper here takes and returns them.

## Installation

```bash
npm install @editor-components/core
```

## Usage

```ts
import { blockMarks, Compartment, createState, defineMarks, defineNodes, dispatchFilters, dispatchTransaction, effectValues, Facet, inputRules, isActive, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, sequence, StateEffect, StateEffectType, union } from "@editor-components/core";
import { history } from "prosemirror-history";
import { marks, nodes } from "prosemirror-schema-basic";
import { EditorView } from "prosemirror-view";

const extension = union(defineNodes(nodes), defineMarks(marks), plugins.of(history()));
const view = new EditorView(document.body, { state: createState(extension, { content: "<p>Hello</p>" }), dispatchTransaction });

isActive(view, "strong");
```

Give a plain view core's `dispatchTransaction`, as above: it runs the extensions' dispatch filters and records what the view applies for its listeners ([Events](#events)). `Editor.Root` in `@editor-components/react` does both itself.

An extension is an opaque value made of facet inputs. Nodes, marks, plugins, keys, input rules and node views are inputs to the built-in facets in `facets` (`facets.nodes`, `facets.marks`, `nodeAttrs`, `blockMarks`, `plugins`, `dispatchFilters`, `keymap`, `inputRules`, `nodeViews`, `nodeComponents`, `markComponents`), and `defineNodes`, `defineMarks`, `defineNodeAttr`, `definePlugin`, `defineKeymap`, `defineInputRule` and `defineNodeViews` are shorthand for their `of`. Every input rule goes into one prosemirror-inputrules plugin, and `defineInputRule` binds its `undoInputRule` to Backspace (a `deleteBackward` handler at high priority) once, so Backspace right after any rule fired takes it back, with or without an undo history. A UI framework's package draws nodes and marks through `nodeComponents` and `markComponents`, and declares its component types in `ComponentTypes`, so `resolveExtension(extension).components` is typed: `@editor-components/react` makes them React components. `union` combines extensions, and `withPriority(extension, Priority.high)` orders them. A part added twice, by the same object, is kept once, at its highest place. `resolveExtension(extension)` returns ProseMirror's `{ schema, plugins }`, and `resolveExtension(extension, { schema: state.schema, state })` hands back the plugins `state`'s configuration made where their parts are unchanged, so `state.reconfigure` keeps their state; `createState` returns an `EditorState`. Given `{ schema }`, `createState` uses that schema rather than making one from the extension, whose nodes and marks must be in it: the schema of a CRDT binding's document, so its node types are the editor's own and `content` in it is used as it is.

An extension's type carries the names of the nodes and marks it defines, so `resolveExtension(extension).schema` is a `Schema<"doc" | "paragraph" | …, "strong" | …>` and `schema.nodes.heading` is checked.

| API | Description |
|---|---|
| `defineFacet`, `facetValue` | Extension points, and their values in a state. |
| `defineCompartment` | A part of the configuration that can change while the editor runs. |
| `defineEffect`, `addEffects`, `effectsIn`, `effectValues`, `effectOf` | Typed values a transaction carries to a plugin's state, which move with the document when they hold positions. See [Effects](#effects). |
| `transactionListeners`, `onEffect`, `addTransactionListener` | Listeners told of each dispatch a view applies, and of each effect of a kind: events. See [Events](#events). |
| `defineMode`, `setMode`, `modeOf`, `isEditable` | Edit, suggest, comment or view. See [Modes](#modes). |
| `dispatchTransaction` | A plain view's `dispatchTransaction`: through the dispatch filters, applied, and recorded for the listeners. |
| `filterDispatch` | The transaction a view dispatches in place of another, through `dispatchFilters`, or `null` when a filter drops it. See [Dispatch filters](#dispatch-filters). |
| `recordTransactions`, `rebaseTransaction` (from `@editor-components/core/binding`) | For a view whose state is kept outside it: recording what it applied for the listeners, and a transaction made from a document the editor has moved past, as one on the newest state, its steps, selection and effects mapped over what was applied since, as prosemirror-collab's `rebaseSteps` does. `Editor.Root` uses both; a plain `EditorView` with core's `dispatchTransaction` needs neither. |
| `readMutations` (from `@editor-components/core/binding`) | `readMutations(view, mutations)`: the transactions prosemirror-view's own observer makes of DOM mutations, held rather than dispatched, for a binding that draws the DOM itself and must read an edit the browser made without `beforeinput` (`Editor.Root` does). It uses the view's `readDOMChange` where prosemirror-view has one ([proposed upstream](../../docs/upstream/prosemirror-view-read-dom-change.md)), and otherwise its private reader, checked first: null where a release keeps it otherwise. |
| `defineCommand`, `enter`, `deleteBackward`, `deleteForward`, `indent`, `outdent`, `keysOf`, `ariaKeyShortcuts` | Commands that extensions add handlers to, with `command.handler(fn)` (or `command.keyHandler(fn)`, for its keys alone), rebound with `command.bind(keys)`; `keysOf` reads the keys one is bound to, and `ariaKeyShortcuts(keys)` writes them for `aria-keyshortcuts`. |
| `createState`, `resolveExtension`, `parseContent` | A state, or a schema and plugins, from an extension; content from a node, JSON or HTML. |
| `toggleMark`, `setBlockType`, `wrapIn` | prosemirror-commands' own, for a mark or node type, or its name. |
| `toggleBlockType`, `toggleWrap`, `insertNode` | Commands by type name. Each returns a ProseMirror `Command`. |
| `insertParagraph`, `setContent` | Commands that start a paragraph between blocks, or replace the document. |
| `clearFormatting` | Takes the styles off the selection (bold, colors, code), keeping what marks a range rather than a style (`inclusive: false`: links, suggestions). |
| `sequence` | Several commands as one transaction and one undo step. |
| `isActive` | Whether a mark or node type, or its name, is active in a state or a view. |
| `getHTML`, `getText` | A document as HTML or text. `getHTML(doc, { serializer })` writes it with a `DOMSerializer` of your own. |
| `isInCode($pos)` | Whether a position is in a code textblock (`spec.code`), whose text is plain: no marks, input rules or rich paste. |
| `leafText(leaf)` | A leaf's text, for `textBetween`: its `leafText`, a newline for the schema's line break, else nothing. What `getText` reads leaves as. |
| `randomId()` | 12 random hex characters, for an id of your own: what block ids, suggestions and uploads are made with. It uses `crypto.getRandomValues`, which works on plain-http pages, where `randomUUID` doesn't. |
| `changedRanges` | The ranges a group of transactions wrote, for an `appendTransaction` that normalizes only those; `changedRanges(transactions, include)` counts only the transactions `include` passes. A step that replaces the whole document (y-prosemirror's, for each change another peer makes) counts only where the document differs. |
| `changedMapping` | `changedMapping(tr)`: `tr.mapping`, with a step that replaces the whole document narrowed to the places it differs, one range each, so decorations and positions mapped through it stay put outside the changes rather than collapsing to the document's ends. The children both documents share (a binding that rebuilds the document, as y-prosemirror does, keeps the nodes it didn't change) are matched by identity, and only the runs between them are diffed, so two changes far apart in one replace leave what lies between them in place. Known limits: the mapping it returns is rebuilt from the steps' maps, so it carries none of `tr.mapping`'s mirrors, which prosemirror-collab's rebased steps use to map a position through an undone and redone step exactly; and a node whose markup changed (a paragraph made a heading by another peer, under a binding that replaces the whole document) is diffed as a node replaced, so a position inside it maps to its edge. |
| `isRemoteTransaction` | Whether a transaction brings in another peer's edit. See [Collaboration](#collaboration). |
| `remoteEffect` | The effect that marks a transaction as another peer's edit. |
| `remoteTransactions` | Facet: how a binding's own remote transactions are recognised. |
| `isUndoRedo` | Whether a transaction undoes or redoes an edit made here, by any history the editor has. See [Collaboration](#collaboration). |
| `historyTransactions` | Facet: how a history's undo and redo are recognised (`defineHistory` adds prosemirror-history's). |

`getHTML` and `getText` work anywhere. Parsing HTML (`parseContent`, or `content` given as a string) needs a DOM; on a server, pass documents as JSON. In React, `Editor.Root` waits for the browser to parse HTML content.

## Effects

A plugin's state changes by what a transaction carries to it. An effect is a typed value for that, as CodeMirror's `StateEffect` is, in place of a `setMeta` shape that each side has to agree on:

```ts
import { addEffects, blockMarks, Compartment, dispatchFilters, effectValues, Facet, inputRules, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, StateEffect, StateEffectType } from "@editor-components/core";

const setOpen = StateEffect.define<boolean>();

const menu = new Plugin<boolean>({
  state: { init: () => false, apply: (tr, open) => effectValues(tr, setOpen).at(-1) ?? open },
});

view.dispatch(addEffects(view.state.tr, setOpen.of(true)));
```

`effectValues(tr, kind).at(-1)` is the last value of a kind declared `{ set: true }`, whose each effect sets the whole value (the types refuse it for any other kind), and `effectValues(tr, kind)` the values of every effect of a kind in order (`effectValues(tr, kind).length > 0` asks whether there is one, for an effect with no value, `StateEffect.define<null>()`). A state that several kinds change reads `effectsIn(tr)`, every effect in order, as CodeMirror's `StateField.update` reads `tr.effects`: `for (const e of effectsIn(tr)) if (e.is(add)) …`, so `sequence(add(a), add(b))` keeps both.

Positions in an effect are in the document its transaction makes. An effect that holds one has a `map`, as CodeMirror's `StateEffect.define({ map })`, so it moves when its transaction applies after other changes: `sequence` maps each command's effects through the steps of the commands after it, and `Editor.Root` maps those of a transaction it rebases. Return `undefined` when what it points at is gone, which drops the effect; an effect without `map` is carried as it is.

```ts
const openMenu = StateEffect.define<number>({
  map: (pos, mapping) => (mapping.mapResult(pos).deleted ? undefined : mapping.map(pos)),
});
```

## Events

An effect that no plugin state keeps is an event: something that happens because of a transaction, such as a callback running or focus moving. Listen for it rather than counting it in state:

```ts
import { addEffects, blockMarks, Compartment, dispatchFilters, effectValues, Facet, inputRules, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, onEffect, plugins, StateEffect, StateEffectType, transactionListeners, union } from "@editor-components/core";

const cancelled = StateEffect.define<null>();
const extension = union(
  onEffect(cancelled, (_, { view }) => onCancel(view)),
  transactionListeners.of(({ startState, state }) => {
    if (state.doc !== startState.doc) save(state.doc);
  }),
);
view.dispatch(addEffects(view.state.tr, cancelled.of(null)));
```

`transactionListeners` is CodeMirror's `updateListener`: a listener hears each dispatch the view applies, once, in order, after the view has drawn it, as an update with the `transactions` it applied (the one dispatched and any a plugin appended), `startState` and `state`, and never one a command was only asked about. A view shown several states at once (React draws only the newest of those dispatched in one task) still tells of each.

The view records what it applies where it applies it, so a plugin's `apply` only computes its value: core's `dispatchTransaction` does for a plain view, and `Editor.Root` for its own. A view whose state you keep yourself (react-prosemirror's `ProseMirror` with your `useState`) calls `recordTransactions(view, startState, applied)`, from `@editor-components/core/binding`, with what `applyTransaction` returned. A state the view was given any other way (`view.updateState`), or more dispatches before it draws than it keeps (a hundred), reach the listeners as one update with `gap: true`, no transactions, and the two states: what changed is in those, and nothing is lost silently.

Something that lives outside the view, such as a controller that drives the editor from a toolbar elsewhere on the page, listens through the extension it gives the editor, not through a view: the listener is part of every view made from it, so there is nothing to attach again when the editor remounts.

```ts
const listeners = new Set<(tr: Transaction) => void>();
const controller = {
  extension: transactionListeners.of(({ transactions }) => transactions.forEach((tr) => listeners.forEach((listener) => listener(tr)))),
  onEffect: <T>(type: StateEffectType<T>, fn: (value: T) => void) => {
    const hear = (tr: Transaction) => effectValues(tr, type).forEach(fn);
    listeners.add(hear);
    return () => listeners.delete(hear);
  },
};
const withController = union(extension, controller.extension);
<Editor.Root extension={withController} />;
```

`addTransactionListener(view, fn)` adds one to a running view and returns its removal, for something that comes and goes while one view runs: `useEffectListener` in `@editor-components/react` is built on it.

## Dispatch filters

`dispatchFilters` is what a view dispatches in place of a transaction, highest priority first: a filter returns the transaction, another in its place (the suggest mode records an edit as a suggestion), or `null` to drop it, and the filters after never see a dropped one. `filterDispatch(state, tr)` runs them; `Editor.Root` and core's `dispatchTransaction` do on every dispatch, and a view whose state you keep yourself does before it applies one:

```ts
function dispatch(this: EditorView, tr: Transaction) {
  const next = filterDispatch(state, tr);
  if (!next) return;
  const applied = state.applyTransaction(next);
  recordTransactions(this, state, applied);
  setState(applied.state);
}
```

## Facets

A facet is an extension point that any package can define. Extensions add inputs to it, and `facetValue(state, facet)` reads them combined, highest priority first:

```ts
import { blockMarks, Compartment, dispatchFilters, effectValues, Facet, facetValue, inputRules, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, StateEffect, StateEffectType, union } from "@editor-components/core";

// In a package: toolbar buttons that other extensions contribute. Any button turns the toolbar on.
export const toolbarButtons = Facet.define<Button>({ enables: plugins.of(toolbarPlugin) });

// In another package, or an app:
const extension = union(basic, toolbarButtons.of(boldButton), toolbarButtons.of(linkButton));

// Where it is needed, with a real EditorState:
const buttons = facetValue(view.state, toolbarButtons);
```

`combine` turns the inputs into one value (by default, the array of them) and `combine([])` is the value when nothing adds to the facet. `enables` names an extension added once to any editor that uses the facet.

A facet's value is known for a configuration: in any state with `facetValue`, and while plugins are made, so a plugin function reads it from its context:

```ts
const help = plugins.of((ctx) => helpPlugin(ctx.facet(keymap)));
```

The values live in one plugin per configuration, so `state.reconfigure` with a different configuration starts them afresh.

## Compartments

A compartment is a part of the configuration that can change while the editor runs:

```ts
import { blockMarks, Compartment, dispatchFilters, effectValues, Facet, inputRules, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, StateEffect, StateEffectType, union } from "@editor-components/core";

const spelling = new Compartment();
const state = createState(union(page, spelling.of(defineSpellcheck())));

view.updateState(spelling.reconfigure(view.state, union()));
```

`reconfigure` returns a new `EditorState` from ProseMirror's own `state.reconfigure`. Plugins in both configurations keep their state, and plugins added outside the extension stay. The schema is fixed when a state is made, so a compartment holds plugins, keys, rules and facet inputs, not nodes or marks. In React, `useCompartment(spelling, extension)` does the same while a component is mounted.

Whoever can only dispatch, and doesn't own the state, swaps a compartment in a transaction instead, as CodeMirror's `compartment.reconfigure` effect does:

```ts
limits.swap(limitFacet.of(500))(view.state, view.dispatch);
```

A swap changes facet values only, so a plugin sees it when it reads the facet as it runs, with `facetValue(state, facet)`. `swap` throws when the change would need a new configuration: plugins, keys, rules or views that differ, or a facet that some plugin, keymap or rule read with `ctx.facet` as it was made, which would keep the old value. Read such a facet at use, or reconfigure. The throw is a mistake in the code, not a command that doesn't apply, so a dry run throws too. A swap lasts until the compartment is swapped again or its owner reconfigures that compartment; reconfiguring others (`Editor.Root` adding a menu's keys) keeps it.

## Modes

`defineMode({ mode })` sets what the person may do with the document, as a shared document's access levels do. `setMode(mode)` is the command that changes it while the editor runs (it swaps the mode in a compartment), and `modeOf(state)` reads it. `Editor.Root` takes it as its `mode` prop.

| Mode | The person can | The document |
|---|---|---|
| `"edit"` (the default) | Change it | Changes |
| `"suggest"` | Change it, as suggestions | Changes only through a dispatch filter that records suggestions (`defineSuggestions` in `@editor-components/review`), which marks the transactions it rewrites `allowDocChange`. Without one, it doesn't change. |
| `"comment"` | Select text, and comment on it (`@editor-components/comments`, whose anchors are plugin state) | Doesn't change |
| `"view"` | Select and copy text, open links, fold toggles | Doesn't change |

```ts
import { blockMarks, Compartment, createState, defineMode, dispatchFilters, effectValues, Facet, inputRules, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, setMode, StateEffect, StateEffectType, union } from "@editor-components/core";

const view = new EditorView(place, { state: createState(union(defineBasicExtension(), defineMode({ mode: "view" }))), dispatchTransaction });
setMode("comment")(view.state, view.dispatch);
```

One `filterTransaction` enforces it, whatever dispatched the change: a key, a paste, a drop, a menu, a command run from code. In `"comment"` and `"view"` it lets through anything that leaves the document and the marks for the next typed text alone (a selection, a comment, a fold); in every mode, another peer's edit (`isRemoteTransaction`), so the documents never part, and a change marked with `allowDocChange(tr)`, for the app's own changes (loading a newer version, an upload putting its file's address in). The suggest mode makes those as they are rather than suggest them; `isAllowedDocChange(tr)` says whether a transaction is one.

In `"comment"` and `"view"` the text isn't editable (`contenteditable="false"`) and has `aria-readonly="true"`; it keeps a `tabindex` so it can take focus and its text can be selected. Every mode puts `data-mode` on it. Parts that would edit read the mode (`useEditable`, `useMode` in React) and hide or disable themselves.

## Named commands

`defineCommand({ name, keys, fallback })` returns a ProseMirror `Command` that extensions add handlers to. Run, it tries each handler in priority order until one applies, then the fallback. Its keys are bound once, at low priority, as soon as an extension adds a handler, so a key and a button run the same chain:

```ts
import { blockMarks, Compartment, dispatchFilters, effectValues, enter, Facet, inputRules, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, Priority, StateEffect, StateEffectType, withPriority } from "@editor-components/core";

// Enter at the end of a quote's last line leaves the quote; other handlers and ProseMirror's own Enter run otherwise.
const quoteKeys = enter.handler(leaveQuote);
// A higher priority runs first.
const listKeys = withPriority(enter.handler(continueList), Priority.high);
```

Move a command to other keys with `command.bind(keys)` in place of its defaults (the highest `bind` wins), or take it off its keys with `command.bind([])`. Every package's own shortcut is a named command, so this is how any of them is rebound: `union(defineLinkPopover(), editLink.bind(["Mod-Shift-k"]))`. `keysOf(state, command)` reads the keys a command is bound to, for a hint or `aria-keyshortcuts` (`ariaKeyShortcuts(keys)` writes them as it reads them) that names the key the host chose.

A key can mean more than the command it runs: in a message box Enter sends, but in a list it starts the next item. `command.keyHandler(fn)` is a handler for the command's keys alone: a key bound to the command asks it before the command's handlers, and the command run another way (a Send button) never does. So a handler on `sendMessage` applies to the key and the button, and `sendMessage.keyHandler(continueList)` leaves the button sending. A handler is a command: called without `dispatch` (a button asking whether to enable itself) it only answers, and has no effects, so something to say when a command is refused belongs where it is dispatched, as composer's `sendRules` and `onRefused` do.

`enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent` are built in, bound to Enter, Backspace, Delete, Tab and Shift+Tab. The first three fall back to ProseMirror's base keymap commands. A plugin's `handleKeyDown` and a keymap at a priority above low still run before any handler, so an open menu takes Enter first.

## Collaboration

A collaboration binding (y-prosemirror, prosemirror-collab, Automerge, Loro) dispatches another peer's edits as transactions. `isRemoteTransaction(tr, state)` says whether a transaction is one of those. A binding that dispatches them itself adds the `remoteEffect` effect:

```ts
view.dispatch(addEffects(tr, remoteEffect.of(true)));
```

A binding that marks them its own way is recognised through `remoteTransactions`, by its own plugin key. `@editor-components/collaboration` does this for Yjs, Loro and Automerge (`defineYjsSync`, `defineLoroSync`, `defineAutomergeSync`):

```ts
import { ySyncPluginKey } from "y-prosemirror";

remoteTransactions.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true && !tr.getMeta(ySyncPluginKey)?.isUndoRedoOperation);
```

Don't tell them apart by `addToHistory: false`: local edits kept out of undo carry it too.

A binding's own undo (y-prosemirror's `yUndoPlugin`, loro-prosemirror's `LoroUndoPlugin`) is applied by the binding as it applies a peer's change, but it takes back an edit made here: it is this editor's own, never remote, and it is an undo, as prosemirror-history's is. `isUndoRedo(tr, state)` says so for every history the editor has, through `historyTransactions`; `defineHistory` adds prosemirror-history's, and each `define…Sync` its binding's. This is how y-prosemirror (`isUndoRedoOperation`) and loro-prosemirror (an event `by: "local"`) themselves tell it apart. The packages that record edits (comments' anchors, the suggest mode, the character limit) take an undo back rather than record it, so read `isUndoRedo` rather than prosemirror-history's own. An app with prosemirror-history's plugin and not `defineHistory` adds it:

```ts
import { isUndoRedo } from "prosemirror-history";

historyTransactions.of(isUndoRedo);
```

A plugin that writes in `appendTransaction` (an id, a normalized attribute) skips remote transactions, so only the peer that made an edit writes what follows from it:

```ts
import { blockMarks, Compartment, dispatchFilters, effectValues, Facet, inputRules, isRemoteTransaction, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, StateEffect, StateEffectType } from "@editor-components/core";
import { changedRanges } from "@editor-components/core/internal";
import { Plugin } from "prosemirror-state";

const ids = plugins.of(
  new Plugin({
    appendTransaction(transactions, _old, state) {
      // Only what this peer's own transactions wrote; a remote one's ranges still move them.
      const ranges = changedRanges(transactions, (tr) => !isRemoteTransaction(tr, state));
      return ranges.length ? giveIds(state, ranges) : null;
    },
  }),
);
```

## Diagnostics

Every error the packages throw and every warning they log has a code, `<package>/<what>`, so you
can switch on it rather than on its words. An error is a standard `Error`, `RangeError` or
`TypeError` with a `code`; a warning ends with `[code]`.

```ts
import { blockMarks, Compartment, dispatchFilters, effectValues, Facet, inputRules, isEditorError, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins, StateEffect, StateEffectType } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

if (isEditorError(error, "core/cant-swap")) state = compartment.reconfigure(state, extension);

// An extension's own, named for its package:
throw editorError("my-package/no-block", `No block at ${pos}`, { kind: RangeError });
```

## License

MIT.

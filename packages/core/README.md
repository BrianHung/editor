# @editor-components/core

Extensions for ProseMirror, and helpers over its state and view, with no UI.

Core is a light layer over ProseMirror and never hides it: `EditorState`, `EditorView`, `Transaction`, `Plugin`, `Schema` and `Node` are ProseMirror's own, and every helper here takes and returns them.

## Installation

```bash
npm install @editor-components/core
```

## Usage

```ts
import { createState, isActive, markSpecs, nodeSpecs, plugins, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { history } from "prosemirror-history";
import { marks, nodes } from "prosemirror-schema-basic";
import { EditorView } from "prosemirror-view";

const extension = union(nodeSpecs.of(nodes), markSpecs.of(marks), plugins.of(history()));
const view = new EditorView(document.body, { state: createState(extension, { content: "<p>Hello</p>" }), dispatchTransaction });

isActive(view.state, "strong");
```

Give a plain view core's `dispatchTransaction`, from `@editor-components/core/binding`, as above: it runs the extensions' dispatch filters and records what the view applies for its listeners ([Events](#events)). `Editor.Root` in `@editor-components/react` does both itself.

An extension is an opaque value made of facet inputs. Everything an extension holds is an input to a built-in facet, added with its `of`: `nodeSpecs.of({ … })`, `markSpecs.of({ … })`, `plugins.of(plugin)`, `keymap.of({ "Mod-b": bold.toggle })`, `inputRule.of(rule)`, `nodeViews.of({ … })`, `nodeAttr.of(spec)` and `dispatchFilter.of(fn)`. A feature (`heading()`, `bold()`) is a function returning a union of those inputs. A new extension point is `Facet.define()`. Every input rule goes into one prosemirror-inputrules plugin, and `inputRule.of` binds its `undoInputRule` to Backspace (a `deleteBackward` handler at high precedence) once, so Backspace right after any rule fired takes it back, with or without an undo history. A UI framework's package draws nodes and marks through the `nodeComponents` and `markComponents` facets, and declares its component types in `ComponentTypes` (all three from `@editor-components/core/binding`), so `resolveExtension(extension).components` is typed: `@editor-components/react` makes them React components. `union` combines extensions, and `Prec.high(extension)` (or `highest`, `default`, `low`, `lowest`) orders them, as CodeMirror's `Prec`. A part added twice, by the same object, is kept once, at its highest place. `nodeSpecs`, `markSpecs`, `nodeComponents` and `markComponents` take records by name: a name given at a higher precedence replaces the one below it (`Prec.high(nodeSpecs.of({ doc }))` swaps the document node), and two different values for a name at one precedence throw a `RangeError` (`core/duplicate-name`). `resolveExtension(extension)`, from `@editor-components/core/binding`, returns ProseMirror's `{ schema, plugins }`, and `resolveExtension(extension, { schema: state.schema, state })` hands back the plugins `state`'s configuration made where their parts are unchanged, so `state.reconfigure` keeps their state; `createState` returns an `EditorState`. Given `{ schema }`, `createState` uses that schema rather than making one from the extension, whose nodes and marks must be in it: the schema of a CRDT binding's document, so its node types are the editor's own and `content` in it is used as it is.

| API | Description |
|---|---|
| `Facet.define`, `facetValue` | Extension points, and their values in a state. |
| `Compartment.define` | A part of the configuration that can change while the editor runs. |
| `Effect.define`, `Effect.add`, `Effect.valuesOf` | Typed values a transaction carries to a plugin's state, which move with the document when they hold positions. See [Effects](#effects). |
| `transactionListener`, `onEffect` | Listeners told of each dispatch a view applies, and of each effect of a kind: events. See [Events](#events). |
| `mode`, `setMode`, `modeOf`, `mode.isEditable` | Edit, suggest, comment or view. See [Modes](#modes). |
| `Prec` | Precedence: `Prec.high(extension)` puts it ahead of the default. |
| `Facet.combineConfig` | Merges config facet inputs over defaults; two inputs that set a field differently, with no way given to join them, throw (`core/config-conflict`). |
| `dispatchTransaction` (from `@editor-components/core/binding`) | A plain view's `dispatchTransaction`: through the dispatch filters, applied, and recorded for the listeners. |
| `filterDispatch`, `addTransactionListener`, `settle` (from `@editor-components/core/binding`) | The transaction a view dispatches in place of another, through `dispatchFilter`, or `null` when a filter drops it (see [Dispatch filters](#dispatch-filters)); a listener added to a running view; a state with its reconfigured compartments' plugins made (see [Compartments](#compartments)). |
| `recordTransactions`, `rebaseTransaction` (from `@editor-components/core/binding`) | For a view whose state is kept outside it: recording what it applied for the listeners, and a transaction made from a document the editor has moved past, as one on the newest state, its steps, selection and effects mapped over what was applied since, as prosemirror-collab's `rebaseSteps` does. `Editor.Root` uses both; a plain `EditorView` with core's `dispatchTransaction` needs neither. |
| `readMutations` (from `@editor-components/core/binding`) | `readMutations(view, mutations)`: the transactions prosemirror-view's own observer makes of DOM mutations, held rather than dispatched, for a binding that draws the DOM itself and must read an edit the browser made without `beforeinput` (`Editor.Root` does). It uses the view's `readDOMChange` where prosemirror-view has one ([proposed upstream](../../docs/upstream/prosemirror-view-read-dom-change.md)), and otherwise its private reader, checked first: null where a release keeps it otherwise. |
| `Command.define`, `enter`, `deleteBackward`, `deleteForward`, `indent`, `outdent`, `undo`, `redo`, `Command.keysOf` | Commands that extensions add handlers to, with `command.handlers.of(fn)` (or `command.keyHandlers.of(fn)`, for its keys alone), rebound with `command.keys(keys)`; `Command.keysOf` reads the keys one is bound to (`ariaKeyShortcuts(keys)` in `@editor-components/react` writes them for `aria-keyshortcuts`). |
| `createState`, `parseContent`, `resolveExtension` (from `@editor-components/core/binding`) | A state, or a schema and plugins, from an extension; content from a node, JSON or HTML. |
| `toggleMark`, `setBlockType` | prosemirror-commands' own, for a mark or node type, or its name. |
| `toggleBlockType`, `toggleWrap`, `insertNode` | Commands by type name. Each returns a ProseMirror `Command`. |
| `setContent` | A command that replaces the document. |
| `clearFormatting` | Takes the styles off the selection (bold, colors, code), keeping what marks a range rather than a style (`inclusive: false`: links, suggestions). |
| `Command.sequence` | Several commands as one transaction and one undo step. |
| `isActive` | Whether a mark or node type, or its name, is active in a state or a view. |
| `htmlOf`, `textOf`, `HTMLOptions` (from `@editor-components/core/serialize`) | A document written out as HTML or text, with or without a DOM. `htmlOf(doc, { serializer })` writes it with a `DOMSerializer` of your own. |
| `isRemoteTransaction` (from `@editor-components/core/binding`) | Whether a transaction brings in another peer's edit. See [Collaboration](#collaboration). |
| `attrsReader`, `AttrsOf` | Typed reads of a node's attributes from its spec, with no cast. |
| `phrases`, `phrase`, `Phrases` | Translations of every word the packages show or announce, and a phrase in a state's words. See [Phrases](#phrases). |
| `textDirection`, `textDirection.at`, `Direction` (from `@editor-components/core/binding`) | Which way the editor's text, or a line of it, runs, read from the DOM. See [Direction](#direction). |

`htmlOf` and `textOf` work anywhere. Parsing HTML (`parseContent`, or `content` given as a string) needs a DOM; on a server, pass documents as JSON. In React, `Editor.Root` waits for the browser to parse HTML content.

## Effects

A plugin's state changes by what a transaction carries to it. An effect is a typed value for that, as CodeMirror's `StateEffect` is, in place of a `setMeta` shape that each side has to agree on:

```ts
import { Effect } from "@editor-components/core";
import { Plugin } from "prosemirror-state";

const setOpen = Effect.define<boolean>({ name: "setOpen" });

const menu = new Plugin<boolean>({
  state: { init: () => false, apply: (tr, open) => Effect.valuesOf(tr, setOpen).at(-1) ?? open },
});

view.dispatch(Effect.add(view.state.tr, setOpen.of(true)));
```

`Effect.valuesOf(tr, kind)` gives the values of every effect of a kind in order, `.at(-1)` the last (`Effect.valuesOf(tr, kind).length > 0` asks whether there is one, for an effect with no value, `Effect.define<null>({ name })`). An effect that adds to a value rather than setting it reads every value, so `Command.sequence(add(a), add(b))` keeps both.

Positions in an effect are in the document its transaction makes. An effect that holds one has a `map`, as CodeMirror's `Effect.define({ map })`, so it moves when its transaction applies after other changes: `Command.sequence` maps each command's effects through the steps of the commands after it, and `Editor.Root` maps those of a transaction it rebases. Return `undefined` when what it points at is gone, which drops the effect; an effect without `map` is carried as it is.

```ts fragment
const openMenu = Effect.define<number>({
  name: "openMenu",
  map: (pos, mapping) => (mapping.mapResult(pos).deleted ? undefined : mapping.map(pos)),
});
```

## Events

An effect that no plugin state keeps is an event: something that happens because of a transaction, such as a callback running or focus moving. Listen for it rather than counting it in state:

```ts
import { Effect, onEffect, transactionListener, union } from "@editor-components/core";

const cancelled = Effect.define<null>({ name: "cancelled" });
const extension = union(
  onEffect(cancelled, (_, { view }) => onCancel(view)),
  transactionListener.of(({ startState, state }) => {
    if (state.doc !== startState.doc) save(state.doc);
  }),
);
view.dispatch(Effect.add(view.state.tr, cancelled.of(null)));
```

`transactionListener` is CodeMirror's `updateListener`: a listener hears each dispatch the view applies, once, in order, after the view has drawn it, as an update with the `transactions` it applied (the one dispatched and any a plugin appended), `startState` and `state`, and never one a command was only asked about. A view shown several states at once (React draws only the newest of those dispatched in one task) still tells of each.

The view records what it applies where it applies it, so a plugin's `apply` only computes its value: core's `dispatchTransaction` does for a plain view, and `Editor.Root` for its own. A view whose state you keep yourself (react-prosemirror's `ProseMirror` with your `useState`) calls `recordTransactions(view, startState, applied)`, from `@editor-components/core/binding`, with what `applyTransaction` returned. A state the view was given any other way (`view.updateState`), or more dispatches before it draws than it keeps (a hundred), reach the listeners as one update with `gap: true`, no transactions, and the two states: what changed is in those, and nothing is lost silently.

Something that lives outside the view, such as a controller that drives the editor from a toolbar elsewhere on the page, listens through the extension it gives the editor, not through a view: the listener is part of every view made from it, so there is nothing to attach again when the editor remounts.

```ts fragment
const listeners = new Set<(tr: Transaction) => void>();
const controller = {
  extension: transactionListener.of(({ transactions }) => transactions.forEach((tr) => listeners.forEach((listener) => listener(tr)))),
  onEffect: <T>(type: Effect.Type<T>, fn: (value: T) => void) => {
    const hear = (tr: Transaction) => Effect.valuesOf(tr, type).forEach(fn);
    listeners.add(hear);
    return () => listeners.delete(hear);
  },
};
const withController = union(extension, controller.extension);
<Editor.Root extension={withController} />;
```

`addTransactionListener(view, fn)`, from `@editor-components/core/binding`, adds one to a running view and returns its removal, for something that comes and goes while one view runs: `useEffectListener` in `@editor-components/react` is built on it.

## Dispatch filters

The `dispatchFilter` facet holds what a view dispatches in place of a transaction, highest precedence first: a filter returns the transaction, another in its place (the suggest mode records an edit as a suggestion), or `null` to drop it, and the filters after never see a dropped one. `filterDispatch(state, tr)`, from `@editor-components/core/binding`, runs them; `Editor.Root` and core's `dispatchTransaction` do on every dispatch, and a view whose state you keep yourself does before it applies one:

```ts fragment
function dispatch(this: EditorView, tr: Transaction) {
  const next = filterDispatch(state, tr);
  if (!next) return;
  const applied = state.applyTransaction(next);
  recordTransactions(this, state, applied);
  setState(applied.state);
}
```

## Facets

A facet is an extension point that any package can define. Extensions add inputs to it, and `facetValue(state, facet)` reads them combined, highest precedence first:

```ts fragment
import { Facet, plugins, facetValue, union } from "@editor-components/core";

// In a package: toolbar buttons that other extensions contribute. Any button turns the toolbar on.
export const toolbarButtons = Facet.define<Button>({ name: "toolbarButtons", enables: plugins.of(toolbarPlugin) });

// In another package, or an app:
const extension = union(basic, toolbarButtons.of(boldButton), toolbarButtons.of(linkButton));

// Where it is needed, with a real EditorState:
const buttons = facetValue(view.state, toolbarButtons);
```

`combine` turns the inputs into one value (by default, the array of them) and `combine([])` is the value when nothing adds to the facet. `enables` names an extension added once to any editor that uses the facet.

A facet's value is known for a configuration: in any state with `facetValue`, and to an input computed from it, as CodeMirror's `facet.compute`. A computed input names the facets it reads, and is computed again when a compartment changes one of them:

```ts fragment
const help = plugins.compute([toolbarButtons], (ctx) => helpPlugin(ctx.facet(toolbarButtons)));
```

The values live in one plugin per configuration, so `state.reconfigure` with a different configuration starts them afresh.

## Compartments

A compartment is a part of the configuration that can change while the editor runs, as CodeMirror's:

```ts
import { basicSetup } from "@editor-components/basic";
import { Compartment, createState, Effect, union } from "@editor-components/core";
import { characterCount } from "@editor-components/character-count";

const limit = Compartment.define("limit");
const state = createState(union(basicSetup(), limit.of(characterCount({ maxCharacters: 280 }))));

view.dispatch(Effect.add(view.state.tr, limit.reconfigure(union())));
```

`compartment.reconfigure(extension)` is the one way to change it: an effect, as CodeMirror's, that rides in any transaction, one that edits the document too. Facet values change as it applies. Plugins, keys, rules and views change once the view's dispatch settles the state: core's `dispatchTransaction` and `Editor.Root` do, and a view whose state you keep yourself calls `settle(state)` from `@editor-components/core/binding` on what it applied. Plugins in both configurations keep their state, and plugins added outside the extension stay. The schema is fixed when a state is made, so a compartment holds plugins, keys, rules and facet inputs, not nodes or marks. In a state without the compartment, the effect does nothing. In React, `useCompartment(limit, extension)` does the same while a component is mounted.

## Modes

`mode({ mode })` sets what the person may do with the document, as a shared document's access levels do. `setMode(mode)` is the command that changes it while the editor runs (it reconfigures the mode's compartment), and `modeOf(state)` reads it. `Editor.Root` takes it as its `mode` prop.

| Mode | The person can | The document |
|---|---|---|
| `"edit"` (the default) | Change it | Changes |
| `"suggest"` | Change it, as suggestions | Changes only through a dispatch filter that records suggestions (`suggestions` in `@editor-components/review`), which marks the transactions it rewrites `mode.allowDocChange`. Without one, it doesn't change. |
| `"comment"` | Select text, and comment on it (`@editor-components/comments`, whose anchors are plugin state) | Doesn't change |
| `"view"` | Select and copy text, open links, fold toggles | Doesn't change |

```ts
import { basicSetup } from "@editor-components/basic";
import { createState, mode, setMode, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { EditorView } from "prosemirror-view";

const view = new EditorView(document.body, { state: createState(union(basicSetup(), mode({ mode: "view" }))), dispatchTransaction });
setMode("comment")(view.state, view.dispatch);
```

One `filterTransaction` enforces it, whatever dispatched the change: a key, a paste, a drop, a menu, a command run from code. In `"comment"` and `"view"` it lets through anything that leaves the document and the marks for the next typed text alone (a selection, a comment, a fold); in every mode, another peer's edit (`isRemoteTransaction`), so the documents never part, and a change marked with `mode.allowDocChange(tr)`. That only gets it past the guard: the suggest mode still records it as a suggestion. An edit that can't be one (a move to another page) is marked `mode.directEdit(tr)` as well, which the suggest mode and `suggestions.propose` let in as it is. The app's own writes (an upload putting its file's address in, a link's title) are `mode.bookkeeping(tr)`: all three of past the guard, not a suggestion, and out of the undo history.

In `"comment"` and `"view"` the text isn't editable (`contenteditable="false"`) and has `aria-readonly="true"`; it keeps a `tabindex` so it can take focus and its text can be selected. Every mode puts `data-mode` on it. Parts that would edit read the mode (`useEditable`, `useMode` in React) and hide or disable themselves.

## Named commands

`Command.define({ name, keys, prec, fallback })` returns a ProseMirror `Command` (a `Command.Named`) that extensions add handlers to. Run, it tries each handler in precedence order until one applies, then the fallback. Its keys are bound once, at `prec` (`Prec.low` by default), as soon as an extension adds a handler, so a key and a button run the same chain:

```ts
import { blockquote } from "@editor-components/extensions/blockquote";
import { list } from "@editor-components/extensions/list";
import { enter, Prec } from "@editor-components/core";

// Enter at the end of a quote's last line leaves the quote; other handlers and ProseMirror's own Enter run otherwise.
const quoteKeys = enter.handlers.of(blockquote.leave);
// A higher precedence runs first.
const listKeys = Prec.high(enter.handlers.of(list.continue));
```

Move a command to other keys with `command.keys(keys)` in place of its defaults (the highest `keys` wins), or take it off its keys with `command.keys([])`. Every package's own shortcut is a named command, so this is how any of them is rebound: `union(linkPopover(), linkPopover.edit.keys(["Mod-Shift-k"]))`. `Command.keysOf(state, command)` reads the keys a command is bound to, for a hint or `aria-keyshortcuts` (`ariaKeyShortcuts(keys)` from `@editor-components/react` writes them as it reads them) that names the key the host chose.

A key can mean more than the command it runs: in a message box Enter sends, but in a list it starts the next item. `command.keyHandlers.of(fn)` is a handler for the command's keys alone: a key bound to the command asks it before the command's handlers, and the command run another way (a Send button) never does. So a handler on `composer.send` applies to the key and the button, and `composer.send.keyHandlers.of(list.continue)` leaves the button sending. A handler is a command: called without `dispatch` (a button asking whether to enable itself) it only answers, and has no effects, so something to say when a command is refused belongs where it is dispatched, as composer's `composer.sendRule` and `onRefused` do.

`enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent` are built in, bound to Enter, Backspace, Delete, Tab and Shift+Tab. The first three fall back to ProseMirror's base keymap commands. A plugin's `handleKeyDown` and a keymap at a precedence above low still run before any handler, so an open menu takes Enter first.

## Collaboration

A collaboration binding (y-prosemirror, prosemirror-collab, Automerge, Loro) dispatches another peer's edits as transactions. `isRemoteTransaction(tr, state)`, from `@editor-components/core/binding`, says whether a transaction is one of those. A binding that dispatches them itself adds the `remoteEffect` effect (from `@editor-components/core/internal`, which the packages share and which isn't API):

```ts fragment
view.dispatch(Effect.add(tr, remoteEffect.of(true)));
```

A binding that marks them its own way is recognised through the `remoteTransaction` facet (also `core/internal`), by its own plugin key. `@editor-components/collaboration` does this for Yjs, Loro and Automerge (`yjsSync`, `loroSync`, `automergeSync`):

```ts
import { remoteTransaction } from "@editor-components/core/internal";
import { ySyncPluginKey } from "y-prosemirror";

remoteTransaction.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true && !tr.getMeta(ySyncPluginKey)?.isUndoRedoOperation);
```

Don't tell them apart by `addToHistory: false`: local edits kept out of undo carry it too.

A binding's own undo (y-prosemirror's `yUndoPlugin`, loro-prosemirror's `LoroUndoPlugin`) is applied by the binding as it applies a peer's change, but it takes back an edit made here: it is this editor's own, never remote, and it is an undo, as prosemirror-history's is. `isUndoRedo(tr, state)` (`core/internal`) says so for every history the editor has, through `historyTransaction`; `history` adds prosemirror-history's, and each `define…Sync` its binding's. This is how y-prosemirror (`isUndoRedoOperation`) and loro-prosemirror (an event `by: "local"`) themselves tell it apart. The packages that record edits (comments' anchors, the suggest mode, the character limit) take an undo back rather than record it, so read `isUndoRedo` rather than prosemirror-history's own. An app with prosemirror-history's plugin and not `history` adds it:

```ts
import { historyTransaction } from "@editor-components/core/internal";
import { isHistoryTransaction } from "prosemirror-history";

historyTransaction.of(isHistoryTransaction);
```

A plugin that writes in `appendTransaction` (an id, a normalized attribute) skips remote transactions, so only the peer that made an edit writes what follows from it:

```ts
import { plugins } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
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

## Phrases

Every word the packages show or announce, from a node view's placeholder to a button's `aria-label`
and a live region's "3 blocks selected", is a phrase, as in CodeMirror: the English is written at the
call site and is the key, so English needs no setup and there is no catalogue of keys. A translation
is an input to the `phrases` facet, a record of English to the words to show instead, so it reaches
`toDOM`, node views, plugin views and announcements as well as React parts (`usePhrase()` in
`@editor-components/react` reads the same facet). A record at a higher precedence wins; a phrase no
record has stays English.

```ts
import { createState, phrase, phrases, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";

const german = phrases.of({ "Add a block below": "Block darunter hinzufügen", "$1 of $2": "$1 von $2" });
const state = createState(union(basicSetup(), german));

phrase(state, "$1 of $2", 3, 12); // "3 von 12"
```

`$1`, `$2`… in a phrase are replaced by the arguments after it, a lone `$` is `$1`, and `$$` is a
dollar sign. Inside a compartment, `compartment.reconfigure(phrases.of(…))` changes the language while the
editor runs.

## Direction

Which way text runs comes from the DOM, as CodeMirror's `view.textDirection` does: a `dir`
attribute or CSS `direction` on the editor or anything around it. `textDirection(view)`, from
`@editor-components/core/binding`, reads the editor's, and `textDirection.at(view, pos)` a line's, for a block with a `dir` of its own. The
packages read it where a side matters: ← and → that leave an equation, a captioned block, a column
or a table, or move through a completion grid or into a submenu, go backward and forward by it (in
right-to-left text ← goes forward, as CodeMirror's `cursorCharLeft` does), and a block's handle and
a menu's alignment follow it (`useTextDirection()` in `@editor-components/react`).

## Diagnostics

Every error the packages throw and every warning they log has a code, `<package>/<what>`, so you
can switch on it rather than on its words. An error is a standard `Error`, `RangeError` or
`TypeError` with a `code`; a warning ends with `[code]`.

```ts
import type { EditorError } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

function report(error: unknown) {
  if ((error as Partial<EditorError>).code === "core/duplicate-name") console.warn("Two extensions name one node differently.");
}

// An extension's own, named for its package and added to the codes by declaration merging:
declare module "@editor-components/core" {
  interface DiagnosticCodes {
    "my-package/no-block": "my-package";
  }
}
throw editorError("my-package/no-block", `No block at ${pos}`, { kind: RangeError });
```

## License

MIT.

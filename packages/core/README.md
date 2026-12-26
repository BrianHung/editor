# @editor-components/core

Extensions for ProseMirror, and helpers for its state and view, with no UI.

Core is a thin layer that never hides ProseMirror. `EditorState`, `EditorView`, `Transaction`, `Plugin`, `Schema` and `Node` are ProseMirror's own, and every helper takes and returns them.

## Installation

```bash
npm install @editor-components/core
```

## Usage

```ts
import { createState, isActive, markSpecs, nodeSpecs, plugin } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { history } from "prosemirror-history";
import { marks, nodes } from "prosemirror-schema-basic";
import { EditorView } from "prosemirror-view";

const extension = [nodeSpecs.of(nodes), markSpecs.of(marks), plugin.of(history())];
const view = new EditorView(document.body, { state: createState(extension, { content: "<p>Hello</p>" }), dispatchTransaction });

isActive(view.state, "strong");
```

Give a plain view core's `dispatchTransaction`, from `@editor-components/core/binding`, as above. It runs the extensions' corrections and records what the view applies for its listeners ([Events](#events)). `Editor.Root` in `@editor-components/react` does both itself.

An extension is an opaque value made of facet inputs. A facet is a named slot that extensions add values to ([Facets](#facets)). Each built-in facet has an `of`: `nodeSpecs.of({ … })`, `markSpecs.of({ … })`, `plugin.of(plugin)`, `keymap.of({ "Mod-b": bold.toggle })`, `inputRule.of(rule)`, `nodeViews.of({ … })`, `nodeAttr.of(spec)` and `correction.of(fn)`. An extension such as `heading()` or `bold()` is a function that returns a union of these inputs. `Facet.define()` makes a new facet.

All input rules share one prosemirror-inputrules plugin. Backspace right after a rule fires takes it back, with or without an undo history.

A UI framework's package draws nodes and marks through the `nodeComponents` and `markComponents` facets. It declares its component types in `ComponentTypes`, so `resolveExtension(extension).components` is typed. All three are in `@editor-components/core/binding`; `@editor-components/react` uses them for React components.

An array of extensions is an extension, nested as deep as you like, as in CodeMirror. `Prec.high(extension)`, or `highest`, `default`, `low` and `lowest`, orders them. The same object added twice is kept once, at its highest place. `nodeSpecs`, `markSpecs`, `nodeComponents` and `markComponents` take records by name. A name at a higher precedence replaces the one below it: `Prec.high(nodeSpecs.of({ doc }))` swaps the document node. Two different values for one name at the same precedence throw a `RangeError` (`core/duplicate-name`).

`resolveExtension(extension)`, from `@editor-components/core/binding`, returns ProseMirror's `{ schema, plugins }`. With `{ schema: state.schema, state }`, it reuses unchanged plugins, so `state.reconfigure` keeps their state. `createState` returns an `EditorState`. Given `{ schema }`, such as a collaboration document's, `createState` uses it; it must contain the extension's nodes and marks.

| API | Description |
|---|---|
| `Facet.define`, `facet.get(state)` | Extension points, and their values in a state. |
| `Compartment.define` | A part of the configuration that can change while the editor runs. |
| `StateEffect.define`, `StateEffect.add`, `StateEffect.valuesOf` | Typed values a transaction carries to a plugin's state, which move with the document when they hold positions. See [Effects](#effects). |
| `transactionListener`, `effectListener` | Listeners told of each dispatch a view applies, and of each effect of a kind: events. See [Events](#events). |
| `filePasteHandler`, `fileDropHandler` | Files pasted into the editor, or dropped on it from outside, come to each handler first, highest precedence first, until one returns true. A drop handler also gets `pos`, the position under the pointer. |
| `announce` | An effect whose text screen readers say, from a polite live region the view owns: `StateEffect.add(tr, announce.of(phrase(state, "Folded")))`. For what an edit did that a person sees but a screen reader wouldn't say. |
| `announcement` | What screen readers hear of a state rather than an edit, said once it rests (150ms): `announcement.of((before, after) => count(after) !== count(before) ? phrase(after, "$1 blocks selected", count(after)) : null)`. `""` clears what was said. No transaction carries it. |
| `mode`, `mode.set`, `modeOf`, `mode.isEditable` | Edit, suggest, comment or view. See [Modes](#modes). |
| `Prec` | Precedence: `Prec.high(extension)` puts it ahead of the default. |
| `Facet.combineConfig` | Merges config facet inputs over defaults; two inputs that set a field differently, with no way given to join them, throw (`core/config-conflict`). |
| `dispatchTransaction` (from `@editor-components/core/binding`) | A plain view's `dispatchTransaction`: corrected, applied, and recorded for the listeners. |
| `correctTransaction`, `addTransactionListener`, `settle` (from `@editor-components/core/binding`) | The transaction a view applies in place of another, with its corrections run (see [Corrections](#corrections)); a listener added to a running view; a state with its reconfigured compartments' plugins made (see [Compartments](#compartments)). |
| `applyDispatch`, `recordTransactions`, `rebaseTransaction` (from `@editor-components/core/binding`) | For a view whose state is kept outside it: applying a dispatch as every view does, recording what it applied for the listeners, and a transaction made from a document the editor has moved past, as one on the newest state, its steps, selection and effects mapped over what was applied since, as prosemirror-collab's `rebaseSteps` does. `Editor.Root` uses them; a plain `EditorView` with core's `dispatchTransaction` needs none. |
| `readMutations` (from `@editor-components/core/binding`) | `readMutations(view, mutations)`: the transactions prosemirror-view's own observer makes of DOM mutations, held rather than dispatched, for a binding that draws the DOM itself and must read an edit the browser made without `beforeinput` (`Editor.Root` does). It uses the view's `readDOMChange` where prosemirror-view has one ([proposed upstream](../../docs/upstream/prosemirror-view-read-dom-change.md)), and otherwise its private reader, checked first: null where a release keeps it otherwise. |
| `Command.define`, `enter`, `deleteBackward`, `deleteForward`, `indent`, `outdent`, `undo`, `redo`, `Command.keysOf` | Commands that extensions add handlers to, with `command.handler.of(fn)` (or `command.keyHandler.of(fn)`, for its keys alone), rebound with `command.keys(keys)`; `Command.keysOf` reads the keys one is bound to (`ariaKeyShortcuts(keys)` in `@editor-components/react` writes them for `aria-keyshortcuts`). |
| `createState`, `parseContent`, `resolveExtension` (from `@editor-components/core/binding`) | A state, or a schema and plugins, from an extension; content from a node, JSON or HTML. |
| `toggleMark`, `setBlockType` | prosemirror-commands' own, for a mark or node type, or its name. |
| `toggleBlockType`, `toggleWrap`, `insertNode` | Commands by type name. Each returns a ProseMirror `Command`. |
| `setContent` | A command that replaces the document. |
| `clearFormatting` | Takes the styles off the selection (bold, colors, code), keeping what marks a range rather than a style (`inclusive: false`: links, suggestions). |
| `Command.sequence` | Several commands as one transaction and one undo step. |
| `isActive` | Whether a mark or node type, or its name, is active in a state or a view. |
| `htmlOf`, `textOf`, `HTMLOptions` (from `@editor-components/core/serialize`) | A document written out as HTML or text, with or without a DOM. `htmlOf(doc, { serializer })` writes it with a `DOMSerializer` of your own. |
| `isRemoteTransaction` (from `@editor-components/core/binding`) | Whether a transaction brings in another peer's edit. See [Collaboration](#collaboration). |
| `remoteEffect`, `remoteTransaction`, `historyTransaction`, `isHistoryTransaction`, `positionFinder`, `keptPosition`, `KeptPosition`, `keepsBlockMarks` (from `@editor-components/core/binding`) | What a collaboration binding tells the editor: which transactions are a peer's and which its own undo manager's, how it finds positions again after a peer's change, and whether its replica keeps marks on blocks. See [Collaboration](#collaboration). |
| `attrsReader`, `AttrsOf` | Typed reads of a node's attributes from its spec, with no cast. |
| `phrases`, `phrase`, `Phrases` | Translations of every word the packages show or announce, and a phrase in a state's words. See [Phrases](#phrases). |
| `textDirection`, `textDirection.at`, `Direction` (from `@editor-components/core/binding`) | Which way the editor's text, or a line of it, runs, read from the DOM. See [Direction](#direction). |

`htmlOf`, `textOf` and parsing HTML (`parseContent`, or `content` as a string) work anywhere: on a server, HTML is read with [linkedom](https://github.com/WebReflection/linkedom), by the same `parseDOM` rules as in a browser, so a server renders what the browser will.

## Effects

An effect is a typed value a transaction carries to a plugin's state, in place of an untyped `setMeta`:

```ts
import { StateEffect } from "@editor-components/core";
import { Plugin } from "prosemirror-state";

const setOpen = StateEffect.define<boolean>({ name: "setOpen" });

const menu = new Plugin<boolean>({
  state: { init: () => false, apply: (tr, open) => StateEffect.valuesOf(tr, setOpen).at(-1) ?? open },
});

view.dispatch(StateEffect.add(view.state.tr, setOpen.of(true)));
```

`StateEffect.valuesOf(tr, kind)` returns the values of every effect of a kind, in order; `.at(-1)` is the last. For an effect with no value, `StateEffect.define<null>({ name })`, check `StateEffect.valuesOf(tr, kind).length > 0`. An effect that adds to a value should read every value, so `Command.sequence(add(a), add(b))` keeps both.

An effect that holds a position needs a `map`, so the position moves when other changes apply first. `Command.sequence` and `Editor.Root` call it. Return `undefined` when the target is gone to drop the effect. An effect without `map` is carried unchanged.

```ts fragment
const openMenu = StateEffect.define<number>({
  name: "openMenu",
  map: (pos, mapping) => (mapping.mapResult(pos).deleted ? undefined : mapping.map(pos)),
});
```

## Events

An effect that no plugin state keeps is an event, such as a callback running or focus moving. Listen for it rather than storing it in state:

```ts
import { StateEffect, effectListener, transactionListener } from "@editor-components/core";

const cancelled = StateEffect.define<null>({ name: "cancelled" });
const extension = [
  effectListener(cancelled, (_, { view }) => onCancel(view)),
  transactionListener.of(({ startState, state }) => {
    if (state.doc !== startState.doc) save(state.doc);
  }),
];
view.dispatch(StateEffect.add(view.state.tr, cancelled.of(null)));
```

A `transactionListener` hears each dispatch the view applies, once, in order, after the view draws it. The update has the applied `transactions` (including any a plugin appended), `startState` and `state`. A command only asked whether it applies never reaches it. When React draws only the newest of several states, the listener still hears each.

If you keep the view's state yourself, apply each transaction with `applyDispatch(state, tr, { view })` from `@editor-components/core/binding`: it corrects and filters it, asks the change listeners, settles the new state and records what the view applied. It returns what it applied, `{ state, transactions }`, or null where a filter or a listener refused the change. In React, `useEditorDispatch(setState)` does this. A state set another way (`view.updateState`), or over a hundred dispatches before a draw, reaches listeners as one update with `untracked: true`, no transactions, and both states.

Code outside the view, such as a toolbar elsewhere on the page, listens through an extension it gives the editor. Every view made from it has the listener, so a remount needs no reattaching.

```ts fragment
const listeners = new Set<(tr: Transaction) => void>();
const controller = {
  extension: transactionListener.of(({ transactions }) => transactions.forEach((tr) => listeners.forEach((listener) => listener(tr)))),
  effectListener: <T>(type: StateEffect.Type<T>, fn: (value: T) => void) => {
    const hear = (tr: Transaction) => StateEffect.valuesOf(tr, type).forEach(fn);
    listeners.add(hear);
    return () => listeners.delete(hear);
  },
};
const withController = [extension, controller.extension];
<Editor.Root extensions={withController} />;
```

`addTransactionListener(view, fn)`, from `@editor-components/core/binding`, adds a listener to a running view and returns a function that removes it. `useEffectListener` in `@editor-components/react` uses it.

## Corrections

A plugin's `filterTransaction` refuses a transaction and never changes it. A `correction` adds the steps that keep an invariant to each of the editor's own transactions: `state.apply` runs it and appends what it adds in the same undo event, so a bare `EditorState` is corrected as a view is. The suggest mode records an edit as suggestions, which replaces the edit, and only the code applying a transaction can replace it: applied first and taken back after, the edit would carry every position a plugin keeps through it, as a comment's range through a delete. So each dispatch applies `correctTransaction(state, tr)` from `@editor-components/core/binding`, as `Editor.Root` and core's `dispatchTransaction` do, and the mode's guard refuses an edit the mode records otherwise: applied as it is, it changes nothing. If you keep the view's state yourself, or apply transactions to a bare state, do the same:

```ts fragment
function dispatch(this: EditorView, tr: Transaction) {
  const applied = state.applyTransaction(correctTransaction(state, tr));
  recordTransactions(this, state, applied);
  setState(applied.state);
}
```

## Facets

A facet is a named slot that any package can define and extensions add inputs to. `facet.get(state)` reads the combined inputs, highest precedence first:

```ts fragment
import { Facet, plugin } from "@editor-components/core";

// In a package: toolbar buttons that other extensions contribute. Any button turns the toolbar on.
export const toolbarButtons = Facet.define<Button>({ name: "toolbarButtons", enables: plugin.of(toolbarPlugin) });

// In another package, or an app:
const extension = [basic, toolbarButtons.of(boldButton), toolbarButtons.of(linkButton)];

// Where it is needed, with a real EditorState:
const buttons = toolbarButtons.get(view.state);
```

`combine` turns the inputs into one value, by default their array; `combine([])` is the value with no inputs. `enables` names an extension added once to any editor that uses the facet.

An input can be computed from other facets. It names the facets it reads, and is recomputed when a compartment changes one of them:

```ts fragment
const help = plugin.compute([toolbarButtons], (ctx) => helpPlugin(ctx.facet(toolbarButtons)));
```

`state.reconfigure` with a different configuration computes the values again.

## Compartments

A compartment is a part of the configuration that can change while the editor runs:

```ts
import { basicSetup } from "@editor-components/basic";
import { Compartment, createState, StateEffect } from "@editor-components/core";
import { characterCount } from "@editor-components/character-count";

const limit = Compartment.define("limit");
const state = createState([basicSetup(), limit.of(characterCount({ maxCharacters: 280 }))]);

view.dispatch(StateEffect.add(view.state.tr, limit.reconfigure([])));
```

`compartment.reconfigure(extension)` changes it. It is an effect, so it can ride in any transaction. Plugins, keys, rules and views change when the dispatch settles the state; if you keep the view's state yourself, call `settle(state)` from `@editor-components/core/binding`. Plugins in both configurations keep their state. A compartment can't hold nodes or marks, since the schema is fixed. In React, `useCompartment(limit, extension)` applies an extension while a component is mounted.

## Modes

`mode({ mode })` sets what people may do with the document, like a shared document's access levels. `mode.set(mode)` changes it while the editor runs, and `modeOf(state)` reads it. `Editor.Root` takes it as its `mode` prop.

| Mode | The person can | The document |
|---|---|---|
| `"edit"` (the default) | Change it | Changes |
| `"suggest"` | Change it, as suggestions | Changes only as suggestions, recorded as each edit applies (`suggestions` in `@editor-components/review`), which marks its records `mode.allowDocChange`. Without one, it doesn't change. |
| `"comment"` | Select text, and comment on it (`@editor-components/comments`, whose anchors are plugin state) | Doesn't change |
| `"view"` | Select and copy text, open links, fold toggles | Doesn't change |

```ts
import { basicSetup } from "@editor-components/basic";
import { createState, mode } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { EditorView } from "prosemirror-view";

const view = new EditorView(document.body, { state: createState([basicSetup(), mode({ mode: "view" })]), dispatchTransaction });
mode.set("comment")(view.state, view.dispatch);
```

The mode applies to every change, whatever its source. In `"comment"` and `"view"`, only changes that leave the document and stored marks alone go through, such as a selection or a fold. Another peer's edit always goes through. So does a change marked `mode.allowDocChange(tr)`, which suggest mode still records as a suggestion. `mode.markDirect(tr)` also skips suggest mode, for an edit such as a move to another page. `mode.markBookkeeping(tr)` marks the app's own writes: they go through, aren't suggestions, and skip undo.

In `"comment"` and `"view"` the text has `contenteditable="false"` and `aria-readonly="true"`. It keeps a `tabindex`, so it can take focus and its text can be selected. Every mode sets `data-mode` on it. Parts that edit read the mode (`useEditable`, `useMode` in React) and hide or disable themselves.

## Named commands

`Command.define({ name, keys, prec, fallback })` returns a ProseMirror `Command` (a `Command.Named`) that extensions add handlers to. When run, it tries each handler in precedence order until one applies, then the fallback. Its keys are bound once, at `prec` (`Prec.low` by default), when an extension adds a handler. A key and a button run the same handlers:

```ts
import { blockquote } from "@editor-components/extensions/blockquote";
import { list } from "@editor-components/extensions/list";
import { enter, Prec } from "@editor-components/core";

// Enter at the end of a quote's last line leaves the quote; other handlers and ProseMirror's own Enter run otherwise.
const quoteKeys = enter.handler.of(blockquote.exit);
// A higher precedence runs first.
const listKeys = Prec.high(enter.handler.of(list.continueItem));
```

`command.keys(keys)` replaces a command's default keys; the highest `keys` wins. `command.keys([])` removes them. Every package's keys are named commands, so this rebinds any of them: `[linkPopover(), linkPopover.edit.keys(["Mod-Shift-k"])]`. `Command.keysOf(state, command)` reads a command's keys for a hint or `aria-keyshortcuts`; `ariaKeyShortcuts(keys)` from `@editor-components/react` formats them.

`command.keyHandler.of(fn)` adds a handler that runs only for the command's keys, before its other handlers. So `composer.send.keyHandler.of(list.continueItem)` makes Enter continue a list while the Send button still sends. Called without `dispatch`, a handler only answers, so report a refused command where it is dispatched, as `composer.sendRule` and `onRefused` do.

`enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent` are built in, bound to Enter, Backspace, Delete, Tab and Shift+Tab. The first three fall back to ProseMirror's base keymap. A plugin's `handleKeyDown`, and a keymap above low precedence, run before any handler, so an open menu takes Enter first.

## Collaboration

A collaboration binding (y-prosemirror, prosemirror-collab, Automerge, Loro) dispatches other peers' edits as transactions. `isRemoteTransaction(tr, state)`, from `@editor-components/core/binding`, identifies them. A binding that dispatches them itself adds the `remoteEffect` effect, also from `@editor-components/core/binding`, the entry for binding authors:

```ts fragment
view.dispatch(StateEffect.add(tr, remoteEffect.of(true)));
```

A binding that marks them its own way registers a test with the `remoteTransaction` facet. `@editor-components/collaboration` does this for Yjs, Loro and Automerge (`yjsSync`, `loroSync`, `automergeSync`):

```ts
import { remoteTransaction } from "@editor-components/core/binding";
import { ySyncPluginKey } from "y-prosemirror";

remoteTransaction.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true && !tr.getMeta(ySyncPluginKey)?.isUndoRedoOperation);
```

Don't use `addToHistory: false` to detect them: local edits kept out of undo carry it too.

A binding's own undo (`yUndoPlugin`, `LoroUndoPlugin`) is a local undo, not a remote edit. `isHistoryTransaction(tr, state)` detects undo for every history registered with the `historyTransaction` facet; `history` and each `define…Sync` register theirs. An app using prosemirror-history's plugin without `history` registers it:

```ts
import { historyTransaction } from "@editor-components/core/binding";
import { isHistoryTransaction } from "prosemirror-history";

historyTransaction.of(isHistoryTransaction);
```

A peer's change often reaches the editor as one step over the whole document, which maps positions only by a diff: beside a repeated character it can't tell which one was typed. A binding that knows better, as y-prosemirror's relative positions do, gives `positionFinder`: for a peer's transaction, a function from an old position and side to its new place, or null. Plugins list the positions they need found exactly with `keptPosition` (a comment's ends); a binding with a finder keeps them before the change comes. A replica that can't hold marks on blocks says `keepsBlockMarks.of(false)`, and what would put one there (a block suggested for deletion) is refused; `nodeMarksAsAttrs()` writes them to an attribute for a replica that keeps attributes.

A plugin that writes in `appendTransaction`, such as an id or a normalized attribute, skips remote transactions. Only the peer that made an edit writes what follows from it:

```ts
import { plugin } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { Plugin } from "prosemirror-state";

const ids = plugin.of(
  new Plugin({
    appendTransaction(transactions, _old, state) {
      // Only what this peer's own transactions wrote.
      const own = transactions.filter((tr) => tr.docChanged && !isRemoteTransaction(tr, state));
      return own.length ? giveIds(state, own) : null;
    },
  }),
);
```

## Phrases

Every word the packages show or announce is a phrase. The English text is the key, so English needs no setup. A translation is a record from English to other words, added to the `phrases` facet, and reaches DOM, node views, announcements and React parts (`usePhrase()`). The higher-precedence record wins; untranslated phrases stay English.

```ts
import { createState, phrase, phrases } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";

const german = phrases.of({ "Add a block below": "Block darunter hinzufügen", "$1 of $2": "$1 von $2" });
const state = createState([basicSetup(), german]);

phrase(state, "$1 of $2", 3, 12); // "3 von 12"
```

`$1`, `$2` and so on are replaced by the arguments. A lone `$` is `$1`, and `$$` is a dollar sign. Inside a compartment, `compartment.reconfigure(phrases.of(…))` changes the language while the editor runs.

## Direction

Text direction comes from a `dir` attribute or CSS `direction` on the editor or an ancestor. `textDirection(view)`, from `@editor-components/core/binding`, reads the editor's, and `textDirection.at(view, pos)` a block's own. In right-to-left text, ← moves forward out of equations, captioned blocks, columns and tables, and through completion grids and submenus. Block handles and menu alignment follow it too (`useTextDirection()` in `@editor-components/react`).

## Diagnostics

Every error and warning the packages produce has a code, `<package>/<what>`, to switch on instead of the message. An error is a standard `Error`, `RangeError` or `TypeError` with a `code`. A warning ends with `[code]`.

```ts
import type { EditorError } from "@editor-components/core";

function report(error: unknown) {
  if ((error as Partial<EditorError>).code === "core/duplicate-name") console.warn("Two extensions name one node differently.");
}

// An extension's own, named for its package and added to the codes by declaration merging:
declare module "@editor-components/core" {
  interface DiagnosticCodes {
    "my-package/no-block": "my-package";
  }
}
throw Object.assign(new RangeError(`No block at ${pos}`), { code: "my-package/no-block" });
```

## License

MIT.

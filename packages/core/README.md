# @editor-components/core

Extensions for ProseMirror, and helpers over its state and view, with no UI.

Core is a light layer over ProseMirror and never hides it: `EditorState`, `EditorView`, `Transaction`, `Plugin`, `Schema` and `Node` are ProseMirror's own, and every helper here takes and returns them.

## Installation

```bash
npm i -E @editor-components/core@alpha
```

## Usage

```ts
import { createState, defineMarks, defineNodes, definePlugin, dispatchTransaction, isActive, sequence, union } from "@editor-components/core";
import { history } from "prosemirror-history";
import { marks, nodes } from "prosemirror-schema-basic";
import { EditorView } from "prosemirror-view";

const extension = union(defineNodes(nodes), defineMarks(marks), definePlugin(history()));
const view = new EditorView(document.body, { state: createState(extension, { content: "<p>Hello</p>" }), dispatchTransaction });

isActive(view, "strong");
```

Give a plain view core's `dispatchTransaction`, as above: it runs the extensions' dispatch filters and records what the view applies for its listeners ([Events](#events)). `Editor.Root` in `@editor-components/react` does both itself.

An extension is an opaque value made of facet inputs. Nodes, marks, plugins, keys, input rules and node views are inputs to the built-in facets in `facets` (`facets.nodes`, `facets.marks`, `facets.nodeAttrs`, `facets.blockMarks`, `facets.plugins`, `facets.dispatchFilters`, `facets.keymaps`, `facets.inputRules`, `facets.nodeViews`, `facets.nodeComponents`, `facets.markComponents`), and `defineNodes`, `defineMarks`, `defineNodeAttr`, `definePlugin`, `defineKeymap`, `defineInputRule` and `defineNodeViews` are shorthand for their `of`. Every input rule goes into one prosemirror-inputrules plugin, and `defineInputRule` binds its `undoInputRule` to Backspace (a `deleteBackward` handler at high priority) once, so Backspace right after any rule fired takes it back, with or without an undo history. A UI framework's package draws nodes and marks through `facets.nodeComponents` and `facets.markComponents`, and declares its component types in `ComponentTypes`, so `resolve(extension).components` is typed: `@editor-components/react` makes them React components. `union` combines extensions, and `withPriority(extension, Priority.high)` orders them. A part added twice, by the same object, is kept once, at its highest place. `resolve(extension)` returns ProseMirror's `{ schema, plugins }`; `createState` returns an `EditorState`. Given `{ schema }`, `createState` uses that schema rather than making one from the extension, whose nodes and marks must be in it: the schema of a CRDT binding's document, so its node types are the editor's own and `content` in it is used as it is.

An extension's type carries the names of the nodes and marks it defines, so `resolve(extension).schema` is a `Schema<"doc" | "paragraph" | …, "strong" | …>` and `schema.nodes.heading` is checked.

| API | Description |
|---|---|
| `defineFacet`, `facetValue` | Extension points, and their values in a state. |
| `defineCompartment` | A part of the configuration that can change while the editor runs. |
| `defineEffect`, `addEffects`, `effectsIn`, `effectOf`, `effectsOf`, `hasEffect`, `mapEffects` | Typed values a transaction carries to a plugin's state, which move with the document when they hold positions. See [Effects](#effects). |
| `transactionListeners`, `onEffect`, `addTransactionListener` | Listeners told of each dispatch a view applies, and of each effect of a kind: events. See [Events](#events). |
| `defineMode`, `setMode`, `modeOf`, `isEditable` | Edit, suggest, comment or view. See [Modes](#modes). |
| `dispatchTransaction` | A plain view's `dispatchTransaction`: through the dispatch filters, applied, and recorded for the listeners. |
| `filterDispatch` | The transaction a view dispatches in place of another, through `facets.dispatchFilters`, or `null` when a filter drops it. See [Dispatch filters](#dispatch-filters). |
| `logTransactions`, `rebaseTransaction` (from `@editor-components/core/binding`) | For a view whose state is kept outside it: recording what it applied for the listeners, and a transaction made from a document the editor has moved past, as one on the newest state, its steps, selection and effects mapped over what was applied since, as prosemirror-collab's `rebaseSteps` does. `Editor.Root` uses both; a plain `EditorView` with core's `dispatchTransaction` needs neither. |
| `defineCommand`, `enter`, `deleteBackward`, `deleteForward`, `indent`, `outdent`, `keysOf` | Commands that extensions add handlers to, with `command.handler(fn)` (or `command.keyHandler(fn)`, for its keys alone), rebound with `command.bind(keys)`; `keysOf` reads the keys one is bound to. |
| `createState`, `resolve`, `parseContent` | A state, or a schema and plugins, from an extension; content from a node, JSON or HTML. |
| `toggleMark`, `setBlockType`, `wrapIn` | prosemirror-commands' own, with its arguments, taking a type's name as well as the type. |
| `toggleBlockType`, `toggleWrap`, `insertNode` | Commands by type name. Each returns a ProseMirror `Command`. |
| `setCursor`, `insertParagraph`, `setContent` | Commands that move the cursor, start a paragraph between blocks, or replace the document. |
| `clearFormatting` | Takes the styles off the selection (bold, colors, code), keeping what marks a range rather than a style (`inclusive: false`: links, suggestions). |
| `sequence` | Several commands as one transaction and one undo step. |
| `isActive`, `isInside` | Read a state or a view. |
| `getHTML`, `getText` | A document as HTML or text. `getHTML(doc, { serializer })` writes it with a `DOMSerializer` of your own. |
| `leafText(leaf)` | A leaf's text, for `textBetween`: its `leafText`, a newline for the schema's line break, else nothing. What `getText` reads leaves as. |
| `changedRanges` | The ranges a group of transactions wrote, for an `appendTransaction` that normalizes only those; `changedRanges(transactions, include)` counts only the transactions `include` passes. A step that replaces the whole document (y-prosemirror's, for each change another peer makes) counts only where the document differs. |
| `changedMapping` | `changedMapping(tr)`: `tr.mapping`, with a step that replaces the whole document narrowed to the places it differs, one range each, so decorations and positions mapped through it stay put outside the changes rather than collapsing to the document's ends. The children both documents share (a binding that rebuilds the document, as y-prosemirror does, keeps the nodes it didn't change) are matched by identity, and only the runs between them are diffed, so two changes far apart in one replace leave what lies between them in place. |
| `isRemoteTransaction` | Whether a transaction brings in another peer's edit. See [Collaboration](#collaboration). |
| `remote` | The effect that marks a transaction as another peer's edit. |
| `remoteTransactions` | Facet: how a binding's own remote transactions are recognised. |

`getHTML` and `getText` work anywhere. Parsing HTML (`parseContent`, or `content` given as a string) needs a DOM; on a server, pass documents as JSON. In React, `Editor.Root` waits for the browser to parse HTML content.

## Block widths

On a page (`@editor-components/page`), a block can sit wider than the text column. The width is in core because code blocks, rows of columns, embeds and media each declare it without depending on one another, and `@editor-components/page/styles.css` reads the one attribute they share. `defineBlockWidth({ type, widths })` lets top-level blocks of a type do so: it adds a `layout` attribute, `null` (in the column), `"wide"` or `"full"`, written and read as `data-layout`, and puts `data-layout` on the block's element whatever draws it (a node view too). `setBlockWidth(width, pos)` sets it, and `blockWidthOf(node)` reads it. Each package declares its own blocks; `@editor-components/page/styles.css` places them on the page's grid.

## Block types

The kinds of block an editor offers are a facet, `blockTypes`, that each extension adds its own to: `defineHeading()` adds a heading of each level it offers, `defineTable()` a table, `defineColumns()` two to five columns. A `/` menu, a block's "Turn into" and a toolbar's block menu all read `blockTypesOf(state)`, so adding an extension adds its blocks to every menu, and removing one takes them out.

```ts
import { blockTypeOf, blockTypes, blockTypesOf } from "@editor-components/core";

blockTypesOf(state).map((type) => type.id); // ["text", "heading-1", …, "bulleted-list", "quote", "table"]
blockTypeOf(state)?.id;                      // "bulleted-list": the kind the selection is in

// Which node each makes: an app that names blocks its own way maps from the schema, not the ids.
blockTypesOf(state).map(({ node, attrs }) => [node, attrs]); // [["paragraph"], ["heading", { level: 1 }], …, ["bullet_list"]]

// A block of your own, offered by every menu.
blockTypes.of({ id: "chart", title: "Chart", group: "media", icon: "chart", node: "chart", insert: insertChart() });
```

| Field | What it is |
|---|---|
| `id` | The kind, the same whichever extension makes it: a nested list's bulleted list and a flat list's are both `"bulleted-list"`. Labels, icons and an order key on it. |
| `title`, `description` | Its name and a line on it, in English. A React app replaces them with `BlockTypeLabels` (`@editor-components/react`). |
| `group` | Its kind, for a menu's sections: `"text"`, `"list"`, `"block"`, `"media"`, `"math"`, `"inline"`, `"layout"`. |
| `keywords`, `markdown`, `keys` | Other words it is found by, what typed at a line's start makes it (`"##"`), and the keys that make it (`"Mod-Alt-2"`). |
| `icon` | The icon's name in the app's own set (`"heading2"`). Packages draw no icons; the registry's `block-types` maps names to `editor-icons`. |
| `node`, `attrs` | The node it makes, by its schema name, and the attributes that tell it from others of that node: `heading` with `{ level: 1 }`, a flat list's `list` with `{ kind: "task" }`. Every type the packages add has a `node`; an entry of yours that only runs a command (opens the `@` menu) may leave it out. |
| `insert` | What `/` runs to insert one. Without it, `/` runs `turnInto`. |
| `turnInto` | What "Turn into" runs: the selected blocks become this kind, from any block. Without it, "Turn into" doesn't offer it. |
| `isActive(state)` | Whether the selection is in one. |

`blockTypesOf` always has Text (`id: "text"`, node `paragraph`), first, when the schema has a `paragraph` that no extension gave a type, as a CRDT binding's schema does without `defineParagraph`: "Turn into" can always go back to plain text. `defineParagraph` adds its own, with its key, in its place.

`blockTypeOf(state, types?)` is the kind the selection is in: the list whose item's line it is (not the paragraph in it), a toggle heading's heading as the toggle heading, a heading in a quote as the heading, and a paragraph in a quote as the quote.

`turnInto(command, { into?, children? })` makes a block command work from any block, as each block type's `turnInto` does. A block whose text is a list item's or toggle heading's first line leaves it, with its children following it one level out and the items around it staying in their list; a block in a quote or callout leaves it alone. Then `command` makes it the new kind, all in one undo step. With `children`, a command that wraps (a list, a quote, a toggle heading) takes the children in too; `into` names the wrapper it makes, so a block already in one stays and the command can toggle it. `turnInto(setHeading({ level: 1 }))` makes a bulleted item a top-level heading, and `turnInto(toggleOrderedList, { into: "ordered_list", children: true })` makes it a numbered item that keeps its nested items. A dry run, `command(state)`, says whether it can run, for a menu's enabled state.

## Effects

A plugin's state changes by what a transaction carries to it. An effect is a typed value for that, as CodeMirror's `StateEffect` is, in place of a `setMeta` shape that each side has to agree on:

```ts
import { addEffects, defineEffect, effectOf } from "@editor-components/core";

const setOpen = defineEffect<boolean>();

const menu = new Plugin<boolean>({
  state: { init: () => false, apply: (tr, open) => effectOf(tr, setOpen) ?? open },
});

view.dispatch(addEffects(view.state.tr, setOpen.of(true)));
```

`effectOf(tr, kind)` is the last value of a kind, `effectsOf(tr, kind)` all of them in order, and `hasEffect(tr, kind)` says whether there is one (for an effect with no value, `defineEffect<null>()`). A state that several kinds change reads `effectsIn(tr)`, every effect in order, as CodeMirror's `StateField.update` reads `tr.effects`: `for (const e of effectsIn(tr)) if (e.is(add)) …`, so `sequence(add(a), add(b))` keeps both.

Positions in an effect are in the document its transaction makes. An effect that holds one has a `map`, as CodeMirror's `StateEffect.define({ map })`, so it moves when its transaction applies after other changes: `sequence` maps each command's effects through the steps of the commands after it, and `Editor.Root` maps those of a transaction it rebases. Return `undefined` when what it points at is gone, which drops the effect; an effect without `map` is carried as it is. `mapEffects(effects, mapping)` does it for a list.

```ts
const openMenu = defineEffect<number>({
  map: (pos, mapping) => (mapping.mapResult(pos).deleted ? undefined : mapping.map(pos)),
});
```

## Events

An effect that no plugin state keeps is an event: something that happens because of a transaction, such as a callback running or focus moving. Listen for it rather than counting it in state:

```ts
import { addEffects, defineEffect, onEffect, transactionListeners, union } from "@editor-components/core";

const cancelled = defineEffect<null>();
const extension = union(
  onEffect(cancelled, (_, { view }) => onCancel(view)),
  transactionListeners.of(({ startState, state }) => {
    if (state.doc !== startState.doc) save(state.doc);
  }),
);
view.dispatch(addEffects(view.state.tr, cancelled.of(null)));
```

`transactionListeners` is CodeMirror's `updateListener`: a listener hears each dispatch the view applies, once, in order, after the view has drawn it, as an update with the `transactions` it applied (the one dispatched and any a plugin appended), `startState` and `state`, and never one a command was only asked about. A view shown several states at once (React draws only the newest of those dispatched in one task) still tells of each.

The view records what it applies where it applies it, so a plugin's `apply` only computes its value: core's `dispatchTransaction` does for a plain view, and `Editor.Root` for its own. A view whose state you keep yourself (react-prosemirror's `ProseMirror` with your `useState`) calls `logTransactions(view, startState, applied)`, from `@editor-components/core/binding`, with what `applyTransaction` returned. A state the view was given any other way (`view.updateState`), or more dispatches before it draws than it keeps (a hundred), reach the listeners as one update with `gap: true`, no transactions, and the two states: what changed is in those, and nothing is lost silently.

Something that lives outside the view, such as a controller that drives the editor from a toolbar elsewhere on the page, listens through the extension it gives the editor, not through a view: the listener is part of every view made from it, so there is nothing to attach again when the editor remounts.

```ts
const listeners = new Set<(tr: Transaction) => void>();
const controller = {
  extension: transactionListeners.of(({ transactions }) => transactions.forEach((tr) => listeners.forEach((listener) => listener(tr)))),
  onEffect: <T>(type: EffectType<T>, fn: (value: T) => void) => {
    const hear = (tr: Transaction) => effectsOf(tr, type).forEach(fn);
    listeners.add(hear);
    return () => listeners.delete(hear);
  },
};
<Editor.Root extension={union(extension, controller.extension)} />;
```

`addTransactionListener(view, fn)` adds one to a running view and returns its removal, for something that comes and goes while one view runs: `useEffectListener` in `@editor-components/react` is built on it.

## Dispatch filters

`facets.dispatchFilters` is what a view dispatches in place of a transaction, highest priority first: a filter returns the transaction, another in its place (the suggest mode records an edit as a suggestion), or `null` to drop it, and the filters after never see a dropped one. `filterDispatch(state, tr)` runs them; `Editor.Root` and core's `dispatchTransaction` do on every dispatch, and a view whose state you keep yourself does before it applies one:

```ts
function dispatch(this: EditorView, tr: Transaction) {
  const next = filterDispatch(state, tr);
  if (!next) return;
  const applied = state.applyTransaction(next);
  logTransactions(this, state, applied);
  setState(applied.state);
}
```

## Facets

A facet is an extension point that any package can define. Extensions add inputs to it, and `facetValue(state, facet)` reads them combined, highest priority first:

```ts
import { defineFacet, definePlugin, facetValue, union } from "@editor-components/core";

// In a package: toolbar buttons that other extensions contribute. Any button turns the toolbar on.
export const toolbarButtons = defineFacet<Button>({ enables: definePlugin(toolbarPlugin) });

// In another package, or an app:
const extension = union(basic, toolbarButtons.of(boldButton), toolbarButtons.of(linkButton));

// Where it is needed, with a real EditorState:
const buttons = facetValue(view.state, toolbarButtons);
```

`combine` turns the inputs into one value (by default, the array of them) and `combine([])` is the value when nothing adds to the facet. `enables` names an extension added once to any editor that uses the facet.

`facet.derive(state => value)` adds an input read from each state. Core notes what it reads (the document, the selection, stored marks, a plugin's state through its key, another facet) and reads it again only when one of those changed, so there is no list of dependencies to keep. An output that `compare`s equal keeps the old value. Only reads through the state it is given are noted: a variable or ref its function closes over, or another state, isn't, so a change to that alone doesn't read it again; keep such a value in a plugin's state or a compartment. A plugin that asks for a derived facet while a state is being made (in its own `init` or `apply`, before the facets' field is there) gets it worked out once for that state, not once per ask.

A facet defined with `static: true` takes only `of` inputs. Its value is known while plugins are made, so a plugin function reads it from its context:

```ts
const help = definePlugin((ctx) => helpPlugin(ctx.facet(facets.keymaps)));
```

The values live in one plugin per configuration, so `state.reconfigure` with a different configuration starts them afresh.

## Compartments

A compartment is a part of the configuration that can change while the editor runs:

```ts
import { defineCompartment, union } from "@editor-components/core";

const spelling = defineCompartment();
const state = createState(union(page, spelling.of(defineSpellcheck())));

view.updateState(spelling.reconfigure(view.state, union()));
```

`reconfigure` returns a new `EditorState` from ProseMirror's own `state.reconfigure`. Plugins in both configurations keep their state, and plugins added outside the extension stay. The schema is fixed when a state is made, so a compartment holds plugins, keys, rules and facet inputs, not nodes or marks. In React, `useCompartment(spelling, extension)` does the same while a component is mounted.

## Modes

`defineMode(mode)` sets what the person may do with the document, as a shared document's access levels do. `setMode(state, mode)` changes it while the editor runs (it holds the mode in a compartment), and `modeOf(state)` reads it. `Editor.Root` takes it as its `mode` prop.

| Mode | The person can | The document |
|---|---|---|
| `"edit"` (the default) | Change it | Changes |
| `"suggest"` | Change it, as suggestions | Changes only through a dispatch filter that records suggestions (`defineSuggestions` in `@editor-components/review`), which marks its transactions `asSuggestion`. Without one, it doesn't change. |
| `"comment"` | Select text, and comment on it (`@editor-components/comments`, whose anchors are plugin state) | Doesn't change |
| `"view"` | Select and copy text, open links, fold toggles | Doesn't change |

```ts
import { createState, defineMode, setMode, union } from "@editor-components/core";

const view = new EditorView(place, { state: createState(union(defineBasicExtension(), defineMode("view"))), dispatchTransaction });
view.updateState(setMode(view.state, "comment"));
```

One `filterTransaction` enforces it, whatever dispatched the change: a key, a paste, a drop, a menu, a command run from code. In `"comment"` and `"view"` it lets through anything that leaves the document and the marks for the next typed text alone (a selection, a comment, a fold); in every mode, another peer's edit (`isRemoteTransaction`), so the documents never part, and a change marked with `allowDocChange(tr)`, for the app's own changes (loading a newer version, an upload putting its file's address in). The suggest mode makes those as they are rather than suggest them; `isAllowedDocChange(tr)` says whether a transaction is one. `isAllowedIn(state, tr)` is the same test, for a button that asks whether its command would get through.

In `"comment"` and `"view"` the text isn't editable (`contenteditable="false"`) and has `aria-readonly="true"`; it keeps a `tabindex` so it can take focus and its text can be selected. Every mode puts `data-mode` on it. Parts that would edit read the mode (`useEditable`, `useMode` in React) and hide or disable themselves.

## Named commands

`defineCommand({ name, keys, fallback })` returns a ProseMirror `Command` that extensions add handlers to. Run, it tries each handler in priority order until one applies, then the fallback. Its keys are bound once, at low priority, as soon as an extension adds a handler, so a key and a button run the same chain:

```ts
import { enter, Priority, withPriority } from "@editor-components/core";

// Enter at the end of a quote's last line leaves the quote; other handlers and ProseMirror's own Enter run otherwise.
const quoteKeys = enter.handler(leaveQuote);
// A higher priority runs first.
const listKeys = withPriority(enter.handler(continueList), Priority.high);
```

Move a command to other keys with `command.bind(keys)` in place of its defaults (the highest `bind` wins), or take it off its keys with `command.bind([])`. Every package's own shortcut is a named command, so this is how any of them is rebound: `union(defineLinkPopover(), editLink.bind(["Mod-Shift-k"]))`. `keysOf(state, command)` reads the keys a command is bound to, for a hint or `aria-keyshortcuts` that names the key the host chose.

A key can mean more than the command it runs: in a message box Enter sends, but in a list it starts the next item. `command.keyHandler(fn)` is a handler for the command's keys alone: a key bound to the command asks it before the command's handlers, and the command run another way (a Send button) never does. So a handler on `sendMessage` applies to the key and the button, and `sendMessage.keyHandler(continueList)` leaves the button sending. A handler is a command: called without `dispatch` (a button asking whether to enable itself) it only answers, and has no effects, so something to say when a command is refused belongs where it is dispatched, as composer's `refuseSend` and `onRefused` do.

`enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent` are built in, bound to Enter, Backspace, Delete, Tab and Shift+Tab. The first three fall back to ProseMirror's base keymap commands. A plugin's `handleKeyDown` and a keymap at a priority above low still run before any handler, so an open menu takes Enter first.

## Files pasted and dropped

`defineFilePasteHandler(handler)` and `defineFileDropHandler(handler)` give files pasted into the editor, or dropped on it from outside, to `handler`, before ProseMirror's own paste and drop. Handlers run highest priority first until one returns true; a drop one took has its default prevented. A drop's handler also gets `pos`, the position under the pointer:

```ts
import { defineFileDropHandler, defineFilePasteHandler, union } from "@editor-components/core";

const attachments = union(
  defineFilePasteHandler(({ view, files }) => attach(view, files, view.state.selection.from)),
  defineFileDropHandler(({ view, files, pos }) => attach(view, files, pos)),
);
```

A paste with no files, and a drag that moves content inside the editor, never reach them. `@editor-components/media` takes its files this way. `formatFileSize(bytes)` gives a file's size as people read it: `8 B`, `2.5 KB`, `3 MB`.

Two small helpers the packages share: `randomId()`, 12 random hex characters (block ids, suggestions and uploads use it), and `scrollerOf(element, scrolling?)`, the nearest element above that scrolls up and down, or null for the page; with `scrolling`, only one with more to show than fits.

## Collaboration

A collaboration binding (y-prosemirror, prosemirror-collab, Automerge, Loro) dispatches another peer's edits as transactions. `isRemoteTransaction(tr, state)` says whether a transaction is one of those. A binding that dispatches them itself adds the `remote` effect:

```ts
view.dispatch(addEffects(tr, remote.of(true)));
```

A binding that marks them its own way is recognised through `remoteTransactions`, by its own plugin key:

```ts
import { ySyncPluginKey } from "y-prosemirror";

remoteTransactions.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true);
```

Don't tell them apart by `addToHistory: false`: local edits kept out of undo carry it too.

A plugin that writes in `appendTransaction` (an id, a normalized attribute) skips remote transactions, so only the peer that made an edit writes what follows from it:

```ts
import { changedRanges, definePlugin, isRemoteTransaction } from "@editor-components/core";
import { Plugin } from "prosemirror-state";

const ids = definePlugin(
  new Plugin({
    appendTransaction(transactions, _old, state) {
      // Only what this peer's own transactions wrote; a remote one's ranges still move them.
      const ranges = changedRanges(transactions, (tr) => !isRemoteTransaction(tr, state));
      return ranges.length ? giveIds(state, ranges) : null;
    },
  }),
);
```

## License

MIT.

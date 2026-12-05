# @editor-components/core

Extensions for ProseMirror, and helpers over its state and view, with no UI.

Core is a light layer over ProseMirror and never hides it: `EditorState`, `EditorView`, `Transaction`, `Plugin`, `Schema` and `Node` are ProseMirror's own, and every helper here takes and returns them.

## Installation

```bash
npm i @editor-components/core
```

## Usage

```ts
import { createState, defineMarks, defineNodes, definePlugin, isActive, sequence, union } from "@editor-components/core";
import { history } from "prosemirror-history";
import { marks, nodes } from "prosemirror-schema-basic";
import { EditorView } from "prosemirror-view";

const extension = union(defineNodes(nodes), defineMarks(marks), definePlugin(history()));
const view = new EditorView(document.body, { state: createState(extension, { content: "<p>Hello</p>" }) });

isActive(view, "strong");
```

An extension is a value built from parts: `defineNodes`, `defineMarks`, `defineNodeAttr`, `definePlugin`, `defineKeymap`, `defineInputRule`, `defineNodeView` and `defineComponent`. `union` combines extensions, and `withPriority` (or `prec.high(…)` and the like) orders them by `Priority`. A part added twice, by the same object, is kept once, at its highest place. `resolve(extension)` returns ProseMirror's `{ schema, plugins }`; `createState` returns an `EditorState`.

| API | Description |
|---|---|
| `defineFacet`, `facetValue` | Extension points, and their values in a state. |
| `defineCommand`, `handle`, `enter`, `deleteBackward`, `deleteForward`, `indent`, `outdent` | Commands that extensions add handlers to. |
| `createState`, `resolve`, `parseContent` | A state, or a schema and plugins, from an extension; content from a node, JSON or HTML. |
| `toggleMark`, `setBlockType`, `toggleBlockType`, `wrapIn`, `toggleWrap`, `insertNode`, `setCursor`, `setContent` | Commands by type name. Each returns a ProseMirror `Command`. |
| `sequence` | Several commands as one transaction and one undo step. |
| `isActive`, `isMarkActive`, `isBlockActive`, `isInside` | Read a state or a view. |
| `getHTML`, `getText` | A document as HTML or text. |

HTML in and out needs a DOM; on a server, pass documents as JSON.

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

`combine` turns the inputs into one value (by default, the array of them) and `combine([])` is the value when nothing adds to the facet. `facet.derive(state => value)` adds an input read again on each transaction; an output that `compare`s equal keeps the old value. `enables` names an extension added once to any editor that uses the facet. The values live in one plugin per configuration, so `state.reconfigure` with a different configuration starts them afresh.

## Named commands

`defineCommand(name, { keys, fallback })` returns a ProseMirror `Command` that extensions add handlers to. Run, it tries each handler in priority order until one applies, then the fallback. Its keys are bound once, at low priority, as soon as an extension adds a handler, so a key and a button run the same chain:

```ts
import { enter, prec } from "@editor-components/core";

// Enter at the end of a quote's last line leaves the quote; other handlers and ProseMirror's own Enter run otherwise.
const quoteKeys = enter.handler(leaveQuote);
// A higher priority runs first.
const listKeys = prec.high(enter.handler(splitListItem));
```

`enter`, `deleteBackward`, `deleteForward`, `indent` and `outdent` are built in, bound to Enter, Backspace, Delete, Tab and Shift+Tab. The first three fall back to ProseMirror's base keymap commands. A plugin's `handleKeyDown` and a keymap at a priority above low still run before any handler, so an open menu takes Enter first. `handle(command, handler)` is the same as `command.handler(handler)`.

## License

MIT.

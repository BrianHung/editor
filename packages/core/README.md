# @editor-components/core

Extensions for ProseMirror, and helpers over its state and view, with no UI.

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

An extension is a value built from facets: `defineNodes`, `defineMarks`, `defineNodeAttr`, `definePlugin`, `defineKeymap`, `defineInputRule`, `defineNodeView` and `defineComponent`. `union` combines extensions, and `withPriority` orders them by `Priority`. `resolve(extension)` returns ProseMirror's `{ schema, plugins }`; `createState` returns an `EditorState`.

| API | Description |
|---|---|
| `createState`, `resolve`, `parseContent` | A state, or a schema and plugins, from an extension; content from a node, JSON or HTML. |
| `toggleMark`, `setBlockType`, `toggleBlockType`, `wrapIn`, `toggleWrap`, `insertNode`, `setCursor`, `setContent` | Commands by type name. Each returns a ProseMirror `Command`. |
| `sequence` | Several commands as one transaction and one undo step. |
| `isActive`, `isMarkActive`, `isBlockActive`, `isInside` | Read a state or a view. |
| `getHTML`, `getText` | A document as HTML or text. |

HTML in and out needs a DOM; on a server, pass documents as JSON.

## License

MIT.

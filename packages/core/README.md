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

An extension is a value built from facets: `defineNodes`, `defineMarks`, `defineNodeAttr`, `definePlugin`, `defineKeymap`, `defineInputRule` and `defineNodeView`. `union` combines extensions and `withPriority` orders them. `resolve(extension)` returns ProseMirror's `{ schema, plugins }`; `createState` returns an `EditorState`.

Helpers take a state or a view: `isActive`, `sequence` (several commands as one transaction), `setContent`, `getHTML`, `getText`, `parseContent`. Commands are ProseMirror `Command`s.

## License

MIT.

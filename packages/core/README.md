# @editor-components/core

A thin core over ProseMirror. Extensions are plain values made of nodes, marks, plugins, keys, input rules and node views, and you combine them with `union()`. `resolve` turns them into ProseMirror's schema and plugins, and `createState` into an `EditorState`. The rest are functions of a state or a view (`isActive(view, "heading")`, `sequence(...commands)`, `setContent`, `getHTML`), and any ProseMirror node, mark, plugin or command drops in as it is.

```ts
import { createState, isActive, union, defineNodes, defineMarks, definePlugin } from "@editor-components/core";

const view = new EditorView(place, { state: createState(union(defineNodes(nodes), defineMarks(marks))) });
isActive(view, "strong");
```

See the [repository](https://github.com/BrianHung/editor/tree/v2) for the docs.

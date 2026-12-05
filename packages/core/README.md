# @editor-components/core

A thin core over ProseMirror. Extensions are plain values made of nodes, marks, plugins, keys, input rules, commands and node views, and you combine them with `union()`. Commands are typed from the extensions you pass, and any ProseMirror node, mark or plugin drops in as it is.

```ts
import { createEditor, union, defineNodes, defineMarks, definePlugin } from "@editor-components/core";
```

See the [repository](https://github.com/BrianHung/editor/tree/v2) for the docs.

# @editor-components/extensions

Each feature is one extension, with Notion's keys and Markdown shortcuts. Every extension has its own entry point (`/bold`, `/list`, `/table`, `/trigger`, …). They are plain TypeScript and work in any ProseMirror editor.

```ts
import { defineBasicExtension } from "@editor-components/extensions";
```

See the [repository](https://github.com/BrianHung/editor/tree/v2) for the docs.

---
"@editor-components/markdown": minor
---

First release. Markdown in and out: a `Markdown` built from each package's rules, as prosemirror-markdown builds its serializer and parser (`markdown.serializer`, `markdown.parser`), with `markdown.serialize(doc)` and `markdown.parse(text)` over prosemirror-markdown and markdown-it, `defineMarkdownPaste()` and an opt-in `defineMarkdownCopy()`. Each package adds its nodes' rules from its `/markdown` entry through the `markdownRules` facet, and a node of your own adds one with `defineMarkdown`.

`streamMarkdown(markdown)` reads Markdown as it arrives: `push(chunk)` gives the document so far, parsing only the blocks still being written, so finished blocks stay the same nodes, and the open block reads as it will once finished; `done()` gives the document exactly as `markdown.parse` reads it. Streamed into a schema that puts nodes before any content (a page's title), every document so far is valid, with one title.

What no rule reads is kept as text: inline syntax whose node the schema lacks keeps its delimiters (`$x^2$` in a schema with block equations only reads back as `$x^2$`, not `x^2`).

Breaking: no registry keyed by schema. `toMarkdown(doc)` and `fromMarkdown(text, schema)` are gone: `markdownOf(state)` is the editor's `Markdown`, from its extension's `markdownRules`, so write `markdownOf(state).serialize(doc)` and `markdownOf(state).parse(text)`, and `new Markdown(schema, rules)` builds one without an editor. `streamMarkdown(schema)` is `streamMarkdown(markdown)`. A schema made by hand no longer finds rules through a side table filled as an editor was made.

Built the way prosemirror-markdown is, with no side tables: lists are written by `renderList` with `tightLists`, an item's later paragraphs staying apart; a stream reads each finished block's own text with `parser.parse`, so a block finishes as written. `defineMarkdownPaste` and `defineMarkdownCopy` use the editor's `markdownOf(state)` rather than building their own.

Breaking: a rule's node writer is prosemirror-markdown's own, `(state, node, parent, index)`; there is no fifth argument, and `renderToString` is gone. `writeContainer(state, node, name, attrs, body?)` finds what to write the body with in the serializer's options, which carry the `Markdown`. Lists are tight or loose by their own `tight` attribute, read from the Markdown, so a loose list stays loose; flat-list items with more than a line are written with `wrapBlock`, a blank line between items. Table cells are written in place, a line break in a cell as `<br>`.

Breaking: rules asking for one container share its markdown-it rules by their names, not through a module registry of plugins.

`defineMarkdownPaste` passes on, and `defineMarkdownCopy` leaves the text to ProseMirror, in an editor with no Markdown rules.

Breaking: `writeContainer` writes the body in place, on the writer's own state, and sizes the fence from the node: longer than any run of colons in its text and any container's fence inside it. A rule says which nodes it writes as containers, `containers: { spoiler: true }` (or a function of the node), so an outer container knows before writing. The serializer's options no longer carry the `Markdown`, and `writeContainer` no longer throws outside one. A closing fence after a block body now follows a blank line (`Inner\n\n:::`).

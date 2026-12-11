---
"@editor-components/markdown": minor
---

First release. Markdown in and out: a `Markdown` built from each package's rules, as prosemirror-markdown builds its serializer and parser (`markdown.serializer`, `markdown.parser`), with `markdown.serialize(doc)` and `markdown.parse(text)` over prosemirror-markdown and markdown-it, `defineMarkdownPaste()` and an opt-in `defineMarkdownCopy()`. Each package adds its nodes' rules from its `/markdown` entry through the `markdownRules` facet, and a node of your own adds one with `defineMarkdown`.

`streamMarkdown(markdown)` reads Markdown as it arrives: `push(chunk)` gives the document so far, parsing only the blocks still being written, so finished blocks stay the same nodes, and the open block reads as it will once finished; `done()` gives the document exactly as `markdown.parse` reads it. Streamed into a schema that puts nodes before any content (a page's title), every document so far is valid, with one title.

What no rule reads is kept as text: inline syntax whose node the schema lacks keeps its delimiters (`$x^2$` in a schema with block equations only reads back as `$x^2$`, not `x^2`).

Breaking: no registry keyed by schema. `toMarkdown(doc)` and `fromMarkdown(text, schema)` are gone: `markdownOf(state)` is the editor's `Markdown`, from its extension's `markdownRules`, so write `markdownOf(state).serialize(doc)` and `markdownOf(state).parse(text)`, and `new Markdown(schema, rules)` builds one without an editor. `streamMarkdown(schema)` is `streamMarkdown(markdown)`. A schema made by hand no longer finds rules through a side table filled as an editor was made.

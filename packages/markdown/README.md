# @editor-components/markdown

Markdown in and out for `@editor-components/core`: a `Markdown` that serializes and parses documents, built from each package's rules, pasting Markdown, and copying as Markdown. It is built on [prosemirror-markdown](https://github.com/ProseMirror/prosemirror-markdown) and [markdown-it](https://github.com/markdown-it/markdown-it). Each package adds the rules for its own nodes through a facet, and a node of your own adds its rule the same way.

## Installation

```bash
npm install @editor-components/markdown prosemirror-markdown
```

## Usage

Add the Markdown rules of each package you use. They come from each package's `/markdown` entry:

```ts
import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { defineTable } from "@editor-components/table";
import { defineTableMarkdown } from "@editor-components/table/markdown";
import { markdownOf } from "@editor-components/markdown";

const extension = union(defineBasicExtension(), defineTable(), defineExtensionsMarkdown(), defineCodeBlockMarkdown(), defineTableMarkdown());
const state = createState(extension);

const markdown = markdownOf(state);
const text = markdown.serialize(state.doc);
const doc = markdown.parse("# Plan\n\n- [ ] Ship");
```

`markdownOf(state)` is the editor's `Markdown`, built once for its configuration from the rules its extension added (the `markdownRules` facet). It is prosemirror-markdown's own pieces, made the way prosemirror-markdown makes its default ones: `markdown.serializer` is a `MarkdownSerializer` of the rules' node and mark writers, and `markdown.parser` a `MarkdownParser` of their token specs. `new Markdown(schema, rules)` builds one from rules you hold, with no editor. A rule for a node the schema doesn't have is skipped, so `defineExtensionsMarkdown()` can go beside any set of extensions.

| Entry | Rules for |
|---|---|
| `@editor-components/extensions/markdown` | `defineExtensionsMarkdown()`: every node and mark in extensions. Each also has its own: `defineListMarkdown()`, `defineCalloutMarkdown()`… |
| `@editor-components/code-block/markdown` | `defineCodeBlockMarkdown()`: code blocks and Mermaid |
| `@editor-components/math/markdown` | `defineMathMarkdown()` |
| `@editor-components/table/markdown` | `defineTableMarkdown()` |
| `@editor-components/media/markdown` | `defineMediaMarkdown()`: images, videos and files |
| `@editor-components/embed/markdown` | `defineEmbedMarkdown()`: embeds and bookmarks |
| `@editor-components/mentions/markdown` | `defineMentionsMarkdown({ kinds? })` |
| `@editor-components/columns/markdown` | `defineColumnsMarkdown()` |
| `@editor-components/toc/markdown` | `defineTableOfContentsMarkdown()` |
| `@editor-components/page/markdown` | `definePageMarkdown()`: the title and settings, as front matter |

## Reading and writing

`markdown.serialize(doc)` writes GitHub's Markdown where it has the syntax. Where it has none, there are two fallbacks:

- A block is a container, the generic directive syntax that remark-directive and markdown-it's containers read: `:::callout{icon="💡" color="gray"}`, its blocks, then `:::`. A container holding another has a longer fence, so they nest.
- Inline content is the HTML the node already writes: `<u>`, `<sub>`, `<span data-color="red">`, a mention's `<span data-node="mention">`. GitHub shows it as HTML.

`markdown.parse(text)` reads GitHub's Markdown (tables, task lists, strikethrough, alerts, bare links), inline HTML, containers and front matter. What no rule reads is kept as text, not refused: a block of HTML becomes a code block in `html` (a paragraph if there are no code blocks), inline HTML no rule knows, such as `<kbd>`, stays as its text, and inline syntax whose node the schema lacks stays as its source, delimiters and all (`$x^2$` with block equations only). HTML comments are dropped. Front matter is found as YAML front matter is: `---` on the first line, to the next line of `---` or `...`, its first line a key or a `#` comment, at least one line a key, and every other unindented line a key, a comment or a key's `- ` item, as in a YAML mapping. It goes to the rules that read it (its top-level `key: value` lines, each value JSON or text; nested lists and mappings aren't read) and is dropped otherwise. A `---` anywhere else, or one followed by a blank line, a list, prose or only headings (`---`, `# Title`, `---`), is a rule, and a rule that opens a document is written `***`.

### Per node

Lossless means `markdown.parse(markdown.serialize(doc))` gives `doc` back.

| Node or mark | Markdown | Lost |
|---|---|---|
| paragraph, heading 1–6, blockquote, horizontal rule | `#`, `>`, `---`. Text that would read as syntax is escaped, at a block's start and after a hard break (`- `, `# `, `1. `, `> `, `===`, and a line that is only `+` or `1.`), as are a heading's closing `#`s (`C #`) and text a linkifier would take for a link (`HTTPS://…`, `_http://…`, `mailto:`, `a@b.com`), and a line's leading space is `&#32;`. A line break in a heading is `<br>` | An empty paragraph. Whitespace at the end of a line |
| bullet and numbered lists | `- `, `3. `, tight or loose as the list's `tight` says (read from the Markdown, tight for a list made in the editor); a list right after one of its kind (to-dos counting as bulleted) takes `*` or `1)` | A tight list with a to-do under one of its items reads back loose. A numbered list that starts past 1, nested in a tight list's item, reads as the item's text (CommonMark lets only `1.` interrupt a paragraph) |
| plain item (a flat list's `"plain"`) | Its blocks, its line and those under it one after another | Its nesting: they read back as blocks side by side |
| to-do (`checklist_item`) | `- [ ] `, `- [x] ` | Nothing. Read back, blocks nested under a task follow it, as a to-do holds only its line, and a task in a numbered list splits it, the items after it keeping their numbers |
| toggle list, toggle heading | `:::toggle` holding the list, or the heading and its blocks | Nothing |
| callout | `:::callout{icon color}`. GitHub's alerts (`> [!TIP]`) read as callouts | Nothing |
| code block, Mermaid | A fence with the language: ```` ```ts {wrap caption="…"} ```` (a caption reads as a `code_figure`), ```` ```mermaid {preview="code"} ````; code in the language `math` is ```` ```math {} ````, as a bare ```` ```math ```` is an equation | Nothing here; GitHub reads only an info string's first word, so it shows such a block as an equation |
| math | `$x$` and `$$` blocks, the block's lines inside a quote or list item like any other's. An equation in a line is always `$x$`, read as pandoc reads it (no space inside either dollar, no digit after the closing one), so a digit right after it is a reference (`$x$&#53;`). A `$` in text is escaped, and a block with a line ending in `$$` is a ```` ```math ```` fence, which reads as an equation | Spaces at either end of an equation. An empty equation in a line. A line break in one, written as a space, and a `$` or a backslash that would end it early or late, escaped |
| table | GitHub's table, the first row the header; `<br>` for a line break in a cell | Merged cells, column widths, a header column, alignment. A first row of plain cells becomes the header |
| image | `![alt](src "title")`; with a caption, width or alignment, in `:::figure{width align}` with the caption | Aspect ratio, an upload in progress. An empty `alt` reads as none |
| inline image | `![alt](src)`; `<img>` reads as one | Nothing |
| video, file | `:::video{src poster title width align}` with the caption, `:::file{src name size mimeType}` | Aspect ratio, an upload in progress |
| embed, bookmark | `:::embed{url width height align}`, `:::bookmark{url title description image icon}`, each with its caption | An embed's aspect ratio |
| columns | `::::columns` holding `:::column{width}` | Nothing |
| table of contents | `:::toc{color}` and `:::` | Nothing |
| mention | `<span data-node="mention" data-id data-kind data-label …>@Ada</span>` | Nothing |
| page title and settings | Front matter: `title`, and each setting that isn't its default | Nothing. Without a `title`, a first `# heading` becomes the title |
| hard break | A backslash at the end of the line, `<br>` in a heading or a table's cell; `<br>` and two trailing spaces read as one | A break at the end of a block |
| bold, italic, strike, code, link | `**`, `*`, `~~`, backticks, `[text](href "title")`, and `[text](<a b.html>)` for an address with a space. Emphasis opening where a delimiter of its own character closed is `__`/`_`, or `<strong>`/`<em>` between two letters, so the two never join into one run; code that starts and ends with a space or a backtick has a space inside each fence | A space in an address reads back as `%20`, as markdown-it encodes it. Whitespace at either end of a mark, moved outside it. Emphasis holding emphasis, where its edge meets a letter (`Tw*~~o~~*`): CommonMark reads delimiters between punctuation and a letter as text |
| underline, subscript, superscript | `<u>`, `<sub>`, `<sup>` | Nothing |
| color | `<span data-color>` for text, `<mark data-background>` for a background; a plain `<mark>` reads as yellow | Nothing |
| suggestions (`insertion`, `deletion`, `modification`) | Not written: their text is written as it is, inserted and deleted alike | The suggestions |
| Any block's id, alignment, color and layout (`wide`, `full`) | Not written | All of them |

Block ids are left out: a document read from Markdown is new content, and `defineBlockIds` gives its blocks ids.

## Streaming

```ts
import { markdownOf, streamMarkdown } from "@editor-components/markdown";

const stream = streamMarkdown(markdownOf(state));
for await (const chunk of reply) render(stream.push(chunk));
render(stream.done());
```

`streamMarkdown(markdown)` reads Markdown as it arrives, for an AI reply. `push(chunk)` adds text and gives the document so far. Only the blocks still being written are parsed again, so each push costs about as much as the last block, and the blocks before it are the same nodes as before. The block being written reads as it will once finished: an open `**`, `` ` ``, link or `$$` equation is closed, and a line that is only a marker (`-`, `1.`, `#`) waits for its text. `done()` gives the document exactly as `markdown.parse` reads the whole text, keeping the nodes that read the same. `@editor-components/message` draws it.

## The clipboard

```ts
import { defineMarkdownCopy, defineMarkdownPaste } from "@editor-components/markdown";

union(extension, defineMarkdownPaste(), defineMarkdownCopy());
```

- `defineMarkdownPaste({ test? })`: pasted plain text that reads as Markdown (`looksLikeMarkdown`) becomes blocks, read by the same rules. HTML on the clipboard is pasted as it is, and so is text pasted as plain text (⌘⇧V) or into code.
- `defineMarkdownCopy()`: the clipboard's plain text is what was copied, as Markdown; part of one block is its words, with their marks, without the block's syntax (`## `, a fence). The HTML on the clipboard is unchanged. Opt-in: without it, plain text is the text alone.

## A rule of your own

A rule maps node and mark names to prosemirror-markdown's serializers, and markdown-it's token names to its parse specs. `defineMarkdown(rule)` adds one, and the first rule for a name wins, so a higher-priority rule replaces a package's.

```ts
import { container, defineMarkdown, tokenAttrs, writeContainer } from "@editor-components/markdown";

defineMarkdown({
  containers: { spoiler: true },
  nodes: {
    spoiler: (state, node) => writeContainer(state, node, "spoiler", { reason: node.attrs.reason }, (inner) => inner.renderContent(node)),
  },
  tokens: {
    container_spoiler: { block: "spoiler", getAttrs: (token) => ({ reason: tokenAttrs(token).reason ?? "" }) },
  },
  plugins: [container("spoiler")],
});
```

| Field | What |
|---|---|
| `nodes`, `marks` | How each is written: prosemirror-markdown's `(state, node, parent, index)` and `{ open, close }` |
| `containers` | The nodes `nodes` writes with `writeContainer`, by name: `true`, or a function saying whether this one is. A container around them takes a longer fence |
| `tokens` | How each markdown-it token is read: prosemirror-markdown's `ParseSpec` |
| `plugins` | markdown-it plugins the tokens need. A core rule can read the schema from `state.env.schema` |
| `escape` | Characters to escape in text, so they aren't read back as syntax: `/\$/` |
| `escapeAfter` | A first character of text written as a reference right after a node, by node name: `{ math_inline: /\d/ }`, as an equation's closing `$` doesn't close before a digit |
| `frontMatter` | `write(doc)` returns keys for the front matter; `read(doc, data)` applies them, `data` being its top-level `key: value` lines |

The syntax helpers the packages use are exported:

- `container(name)` reads `:::name{attrs}` as `container_<name>_open` and `_close`; rules asking for one name share it, by markdown-it's rule names.
- `leafContainer(name, { caption? })` does the same for a block whose content is a caption, or an atom.
- `htmlElement(name, match, { atom? })` reads inline HTML elements as tokens.
- `writeContainer(state, node, name, attrs, body?)` writes a container, its fence longer than any inside it.
- `inlineMarkdown(state, node, escaping)` is a node's inline content as a Markdown string, written by a `MarkdownSerializerState` of its own with `state`'s writers and options, for a writer that escapes `escaping` in all of it (a table's cell escapes every `|`); text's own escape of it is left out.
- `htmlTag(tag, attrs)`, `formatAttrs`, `parseAttrs`, `tokenAttrs` and `closingToken` (the index of the token closing an open one, for a core rule) cover the rest.
- `delimiterFlanks(state, mark, parent, index)` is what the opening and closing delimiters of a mark's run will stand between, as written (`"space"`, `"punctuation"`, `"word"`, or `"other"` beside an inline node): a mark writer uses a delimiter only where CommonMark reads it one way, and the element otherwise. Before writing, whitespace is moved out of exactly the marks whose delimiters would stand against it, so what is written reads back to the same document.
- `closedBefore(state)` is the mark delimiters closed right before what is written next (`**`), for a mark writer whose delimiter would join them into one run (emphasis opens with `_` there).
- `skipBlankLine(state)` puts the next block on the next line, with no blank line between, for a tight list's item whose blocks markdown-it reads as two without one (a fence beside a paragraph).

## Why prosemirror-markdown

It writes and reads ProseMirror documents directly, with our node names, and markdown-it has maintained plugins for what GitHub adds: task lists, alerts, containers, and math through `@mdit/plugin-tex`. `@handlewithcare/remark-prosemirror` (0.1) takes the mdast route instead. It needs unified, remark-parse, remark-stringify, remark-gfm and remark-directive on top, and `hast-util-from-html`, which brings parse5, for the same documents.

## License

MIT

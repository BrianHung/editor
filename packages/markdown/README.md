# @editor-components/markdown

Reads and writes Markdown for `@editor-components/core` documents, and pastes and copies it. It is built on [prosemirror-markdown](https://github.com/ProseMirror/prosemirror-markdown) and [markdown-it](https://github.com/markdown-it/markdown-it). Each package adds rules for its own nodes through a facet, and a node of your own adds its rule the same way.

## Installation

```bash
npm install @editor-components/markdown prosemirror-markdown
```

## Usage

Each extension brings its own Markdown rules:

```ts
import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { table } from "@editor-components/table";
import { markdownOf } from "@editor-components/markdown";

const extension = union(basicSetup(), table());
const state = createState(extension);

const markdown = markdownOf(state);
const text = markdown.serialize(state.doc);
const doc = markdown.parse("# Plan\n\n- [ ] Ship");
```

`markdownOf(state)` returns the editor's `Markdown`, built once from the rules in its `markdownRule` facet. `markdown.serializer` is a prosemirror-markdown `MarkdownSerializer`, and `markdown.parser` a `MarkdownParser`. `new Markdown(schema, rules)` builds one without an editor. A rule for a node the schema lacks is skipped.

Each extension exposes its rules as a member, for a schema that wants them without the extension. Rules without options are a value (`heading.markdown`, `table.markdown`, `image.markdown`). Rules with options are a function (`codeBlock.markdown({ captions })`, `color.markdown({ highlight })`, `mentions.markdown({ kinds })`). The rules, the facet and the syntax helpers live in `@editor-components/markdown/rules`, which doesn't load markdown-it. Only the root entry, with `markdownOf`, loads it.

| Feature | Its Markdown |
|---|---|
| Every node and mark in `@editor-components/extensions` | GitHub's syntax where it has some; callouts and toggles as containers, underline and colors as HTML |
| `codeBlock()` | A fence with its language; Mermaid's is ```` ```mermaid ```` |
| `math()` | `$x^2$` and `$$` blocks |
| `table()` | GitHub's tables |
| `image()`, `video()`, `file()` | Images, videos and files |
| `embed()` | Embeds and bookmarks |
| `mentions({ kinds? })` | Each mention as the HTML it writes |
| `columns()` | Containers of containers |
| `tableOfContents()` | An empty container |
| `pageTitle()`, `pageAttrs()` | The title and settings, as front matter |

## Reading and writing

`markdown.serialize(doc)` writes GitHub's Markdown where it has the syntax. Otherwise it falls back in two ways:

- A block becomes a container, the directive syntax that remark-directive and markdown-it's containers read: `:::callout{icon="💡" color="gray"}`, its blocks, then `:::`. An outer container has a longer fence, so containers nest.
- Inline content becomes the HTML the node already writes: `<u>`, `<sub>`, `<span data-color="red">`, a mention's `<span data-node="mention">`. GitHub shows it as HTML.

`markdown.parse(text)` reads GitHub's Markdown (tables, task lists, strikethrough, alerts, bare links), inline HTML, containers and front matter. Text no rule reads is kept, not rejected:

- A block of HTML becomes an `html` code block, or a paragraph if the schema has no code blocks.
- Unknown inline HTML, such as `<kbd>`, stays as its text.
- Inline syntax for a node the schema lacks stays as source, delimiters included (`$x^2$` with block equations only).
- HTML comments are dropped.

Front matter is YAML between a first-line `---` and the next `---` or `...`, with at least one key. Its top-level `key: value` lines go to the rules that read them, each value JSON or text. Nested lists and mappings aren't read, and unread front matter is dropped. Any other `---` is a horizontal rule, as is one followed by a blank line, a list, prose or only headings (`---`, `# Title`, `---`). A rule at the start of a document is written `***`.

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

Block ids are left out. A document read from Markdown is new content, and `blockIds` gives its blocks ids.

## Streaming

```ts
import { markdownOf, streamMarkdown } from "@editor-components/markdown";

const stream = streamMarkdown(markdownOf(state));
for await (const chunk of reply) render(stream.push(chunk));
render(stream.done());
```

`streamMarkdown(markdown)` parses Markdown as it arrives, such as a model's reply. `push(chunk)` adds text and returns the document so far. Only blocks still being written are parsed again, so earlier blocks stay the same nodes. The block being written parses as it will when finished: an open `**`, `` ` ``, link or `$$` equation is closed, and a line that is only a marker (`-`, `1.`, `#`) waits for its text. `done()` returns the document exactly as `markdown.parse` parses the whole text, keeping nodes that parse the same. `@editor-components/message` displays it.

## The clipboard

```ts
import { union } from "@editor-components/core";
import { markdown } from "@editor-components/markdown";

union(extension, markdown());
```

`markdown({ test? })` is both of these; add one alone for one direction.

- `markdownPaste({ test? })` turns pasted plain text that looks like Markdown (`looksLikeMarkdown`) into blocks. HTML pastes as it is, as does text pasted as plain text (⌘⇧V) or into code.
- `markdownCopy()` puts the copy on the clipboard as Markdown plain text. Part of one block copies its words and marks, without the block's syntax (`## `, a fence). The clipboard's HTML is unchanged. Without it, the plain text has no Markdown.

## A rule of your own

A rule maps node and mark names to prosemirror-markdown's writers, and markdown-it's token names to parse specs. `markdownRule.of(rule)` adds one. The first rule for a name wins, so `Prec.high(markdownRule.of(rule))` replaces a package's.

```ts
import { container, markdownRule, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";

markdownRule.of({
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
| `plugin` | markdown-it plugins the tokens need. A core rule can read the schema from `state.env.schema` |
| `escape` | Characters to escape in text, so they aren't read back as syntax: `/\$/` |
| `escapeAfter` | A first character of text written as a reference right after a node, by node name: `{ math_inline: /\d/ }`, as an equation's closing `$` doesn't close before a digit |
| `frontMatter` | `write(doc)` returns keys for the front matter; `read(doc, data)` applies them, `data` being its top-level `key: value` lines |

`@editor-components/markdown/rules` exports the syntax helpers the packages use:

- `container(name)` reads `:::name{attrs}` as `container_<name>_open` and `_close` tokens. Rules that ask for the same name share one.
- `leafContainer(name, { caption? })` does the same for a block whose content is a caption, or an atom.
- `htmlElement(name, match, { atom? })` reads inline HTML elements as tokens.
- `writeContainer(state, node, name, attrs, body?)` writes a container with a fence longer than any inside it.
- `inlineMarkdown(state, node, escaping)` returns a node's inline content as Markdown, with `escaping` escaped throughout. A table cell uses it to escape every `|`.
- `htmlTag(tag, attrs)`, `formatAttrs`, `parseAttrs`, `tokenAttrs` and `closingToken` cover the rest. `closingToken` finds the token that closes an open one, for a core rule.
- `delimiterFlanks(state, mark, parent, index)` returns what a mark's opening and closing delimiters will stand between: `"space"`, `"punctuation"`, `"word"`, or `"other"` beside an inline node. A mark writer uses a delimiter only where CommonMark reads it one way, and the HTML element otherwise. Whitespace at a mark's edge is moved outside it first, so the output reads back as the same document.
- `closedBefore(state)` returns the mark delimiters closed right before the next output (`**`). A mark writer uses it to avoid joining delimiters into one run; emphasis opens with `_` there.
- `skipBlankLine(state)` puts the next block on the next line, with no blank line. A tight list item needs it where markdown-it would otherwise read two blocks as one (a fence beside a paragraph).

## License

MIT

# @editor-components/extensions

Nodes, marks, keys and input rules for `@editor-components/core`, each in its own extension.

## Installation

```bash
npm install @editor-components/extensions @editor-components/core
```

For all of them at once, with code blocks, use [`@editor-components/basic`](../basic/README.md).

## Usage

```ts
import { union } from "@editor-components/core";
import { bold } from "@editor-components/extensions/bold";
import { doc } from "@editor-components/extensions/doc";
import { history } from "@editor-components/extensions/history";
import { link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";

const extension = union(doc(), paragraph(), list(), bold(), link(), history());

bold.toggle(view.state, view.dispatch);
```

Each extension has its own entry point, such as `@editor-components/extensions/bold`, `/list` or `/link`. The package has no root entry, so importing one extension never loads the others. A command that takes no arguments is the ProseMirror `Command` itself (`bold.toggle`). One that takes arguments is a function that returns one (`heading.set({ level: 2 })`). Tables are in [`@editor-components/table`](../table/README.md).

Mark and list toggles are named commands with keys. `strike.toggle.keys(["Mod-Shift-x"])` changes a key, and `Command.keysOf(state, bold.toggle)` reads a command's keys, so a tooltip shows the key the editor uses. `bold({ delimiters: ["**", "*"] })` with `italic({ delimiters: ["_"] })` makes `*bold*` and `_italic_` as you type.

Node and mark names are ProseMirror's: `paragraph`, `heading`, `bullet_list`, `list_item`, `code_block`, `strong`, `em`. Lists and toggle lists hold `list_item` nodes of `paragraph`s, so use toggle lists with `paragraph()` and `list()`. A to-do is a separate `checklist_item` block. `flatList()` is the other model: one `list` node per item, of any kind, holding any blocks ([prosemirror-flat-list](https://github.com/ocavue/prosemirror-flat-list)). To use it in place of `basicSetup()`'s lists, copy `basicSetup()`'s extensions and put `flatList()` where `list()`, `collapsibleList()` and `checklist()` are.

| Extension | What it adds |
|---|---|
| `heading` | Levels 1–6, each with its own size; `#`–`####` then space (up to `levels`, 4 by default as in Notion, at most 6); ⌘⌥1–⌘⌥4 |
| `paragraph` | The default block; ⌘⌥0 |
| `list` | `-`, `*`, `1.` then space; ⌘⇧8, ⌘⇧7; Tab and Shift+Tab nest, as core's `indent` and `outdent` |
| `checklist` | `[]` then space; ⌘Enter or a click on the box ticks, in an editable editor |
| `collapsibleList` | `>` then space; ⌘Enter folds |
| `flatList` | In place of the three above: `-`, `1.`, `[]` and `>` then space make an item of that kind; Tab and Shift+Tab nest, as core's `indent` and `outdent` (`outdent` does nothing at the top level); Shift+Tab on a block in an item's body takes the blocks after it under it as a `"plain"` item, a block with blocks under it and no marker, which Tab, Shift+Tab, Enter and Backspace make its line again once nothing is under it (one left so otherwise, by a range deleted over its body or a merge, is drawn and written as its line); ⌘⇧8, ⌘⇧7 (`flatList.toggle({ kind })`); ⌘Enter ticks a to-do or folds a toggle |
| `collapsibleHeading` | `>` then space at the start of a heading; ⌘Enter folds; Backspace at its start makes it a plain heading |
| `blockquote` | `>` then space, or `"` with `trigger: '"'`; ⌘⇧9 |
| `callout` | Blocks in a tinted box with an emoji; `callout.toggle` |
| `horizontalRule` | `---` |
| `hardBreak` | Shift+Enter |
| `bold`, `italic`, `underline`, `strike`, `code` | ⌘B, ⌘I, ⌘U, ⌘⇧S or ⌘⇧X, ⌘E; `**`, `*` or `_`, `~~`, `` ` `` |
| `subscript`, `superscript` | ⌘, and ⌘.; each takes the other off |
| `color` | Text and background colors; ⌘⇧H (`color.toggleHighlight`) toggles a background |
| `link` | Links; a URL pasted over selected text links it; a web address typed and followed by a space becomes one; where the text can't be edited (the `"comment"` and `"view"` modes), a click opens a link in a new tab |
| `history` | ⌘Z, ⌘⇧Z and ⌘Y. `undo` and `redo` are core's commands; with `history` they run prosemirror-history's. `group` says what one undo takes back: `"nearby"` (the default) quick edits at one place, `"burst"` every quick edit wherever it is, `"typing"` quick typing alone with every other edit a step of its own, `"word"` a word typed at a time. `history.isolate(tr)` starts an undo step with a transaction, and `history.join(tr)` undoes it with the step before, wherever each is. (Backspace right after a Markdown shortcut takes it back without it: that is core's, with the input rules.) |
| `blockKeys` | Tab stays in the page, Backspace at the start of a block makes it text before it joins, ⌘A selects the block and then everything; `keepFirstHeading` and `tabNests` |
| `blockActions` | ⌘⇧↑ and ⌘⇧↓ (or ⌥⇧↑ and ⌥⇧↓) move the blocks the selection is in; ⌘D duplicates them. The keys are the named commands `blockActions.moveUp`, `blockActions.moveDown` and `blockActions.duplicate`: move one with `blockActions.duplicate.keys(["Mod-Shift-d"])` |
| `baseKeymap` | ProseMirror's own keys, after every extension's: Enter splits, Backspace joins. Backspace's and Delete's other keys (⌘Backspace, Shift-Backspace, ⌘Delete, and on macOS Ctrl-h, Alt-Backspace and Ctrl-d) run `deleteBackward` and `deleteForward`, so they reach the same handlers |
| `selectionSync` | Input right after a click (`beforeinput`, as Android types) acts where you clicked; keys already do |
| `compositionSpan` | Keeps an empty span after the cursor while an input method composes, so Safari doesn't delete an empty block with `position: relative` (a toggle's first line, a table cell) when the composition ends ([prosemirror-safari-ime-span](https://github.com/ocavue/prosemirror-safari-ime-span)) |
| `inactiveSelection` | Selected text stays shaded while focus is in a popover or menu |
| `dropIndicator` | Shows where a drag will drop. Dragged blocks get a line between blocks ([prosemirror-drop-indicator](https://github.com/prosekit/prosemirror-drop-indicator)), placed at any depth and only where they fit; text and files get ProseMirror's drop cursor. Drawn as `[data-slot="editor-drop-indicator"]` and `.editor-drop-cursor`, in `--primary` |
| `gapCursor` | The arrows and a click reach the places between blocks that hold no text, such as before an image or table that starts the page; typing there starts a paragraph. Drawn as `.ProseMirror-gapcursor` |
| `clickBelow` | A click below the last block puts the cursor in an empty text block at the end, adding one unless the last block is one |
| `textAlign` | Left, center, right and justified; ⌘⇧L, ⌘⇧E, ⌘⇧R, ⌘⇧J. Opt-in |
| `trailingNode` | An empty paragraph after a last block that isn't one. Opt-in |
| `placeholder` | Text on an empty block, as `data-placeholder`, and the editor's `aria-placeholder` while the document is empty; `decoration: false` keeps only the `aria-placeholder`, for an app that draws its own. Opt-in |
| `focusMode` | Every block but the one with the cursor fades; `focusMode.set(on)` and `focusMode.toggle`. Opt-in |
| `markdownMarks` | The Markdown around marked text kept in sight (`**bold**`, `*italic*`, `` `code` ``, `~~struck~~`), as decorations only; `delimiters` by mark name, `show: "at-caret"` only around the text being edited. Opt-in. See [Markdown marks](#markdown-marks) |
| `invisibleCharacters` | Spaces as ·, line breaks as ¬ and each paragraph's end as ¶, as decorations only; `invisibleCharacters.set(visible)`, `invisibleCharacters.toggle`, `invisibleCharacters.isVisible(state)`. Opt-in. See [Invisible characters](#invisible-characters) |
| `typography` | Smart quotes and apostrophes, `--` —, `...` …, `->` →, `<-` ←, `>=` ≥, `<=` ≤, `!=` ≠, `+/-` ±, `(c)` ©, `(r)` ®, `(tm)` ™, `1/2` ½, `1/4` ¼, `3/4` ¾; each group off with an option; `<<` «, `2x3` 2×3 and `^2` ² on with theirs. Opt-in. See [Typography](#typography) |

Markdown paste, import and export are in [`@editor-components/markdown`](../markdown/README.md). Each extension carries its own Markdown rules as a member (`heading.markdown`, `color.markdown({ highlight })`), without loading markdown-it.

`blockquote({ trigger: ">" })` makes `> ` start a quote, as in Markdown. `basicSetup()` uses `blockquote({ trigger: '"' })`, so there `" ` makes a quote and `> ` a toggle list. Copy its extensions to change that.

### Typography

`typography({ rules? })` replaces typed characters with typographic ones, except in code. Backspace right after a replacement undoes it. Rules wait for input method composition to end, and skip full-width characters. These groups are on unless set to `false`:

| Rule | Typed | Becomes |
|---|---|---|
| `"quotes"` | `"` `'` | “ ” ‘ ’, opening at the start of a block and after a space, a bracket, a quote, a dash, a line break or CJK punctuation (`他说：“`, `（“`); straight after a CJK letter, opening unless one is open (`他说“你好”`); closing elsewhere, so an apostrophe is ’, and ’90s |
| `"dashes"` | `--` | —, once the next character isn't another `-`, so `---` still makes a divider |
| `"ellipsis"` | `...` | … |
| `"arrows"` | `->` `<-` | → ← |
| `"math"` | `>=` `<=` `!=` `+/-` | ≥ ≤ ≠ ± |
| `"symbols"` | `(c)` `(r)` `(tm)` | © ® ™, in either case |
| `"fractions"` | `1/2` `1/4` `3/4` | ½ ¼ ¾, as a word of their own once a space follows, so 1/2/2026 stays |

These are off unless `rules` includes them:

| Rule | Typed | Becomes |
|---|---|---|
| `"guillemets"` | `<<` `>>` | « » |
| `"multiplication"` | `2x3` `4 x 4` | 2×3 4 × 4, as the second number's first digit is typed, with a space on both sides of the `x` or neither. Never in a word (`a2x3`, `v1x2`) or a hex number (`0x1F`); after Han, kana or Hangul, which have no spaces, a number is a word of its own (`尺寸2×3`) |
| `"superscripts"` | `^2` `^3` | ² ³ |

`typography({ rules: typography.defaultRules.filter((rule) => rule !== "quotes" && rule !== "symbols") })` keeps straight quotes and `(c)`. `typography({ rules: [...typography.defaultRules, "guillemets", "multiplication", "superscripts"] })` turns on every rule.

### Invisible characters

`invisibleCharacters({ visible? })` shows each space as ·, each line break (`hard_break`, or the schema's `linebreakReplacement`) as ¬, and the end of each text block as ¶. They are decorations, so the document never changes. Each is a `[data-slot="editor-invisible-character"]` with a `data-kind` of `space`, `break` or `paragraph`, drawn by `@editor-components/extensions/styles.css`.

In a long document (past about 10,000 positions), they are drawn only near the visible area, so a keystroke on a 100,000-word document costs 0.05 ms rather than 0.48 ms. Without layout, as in a test's DOM, the whole document is drawn.

They show from the start unless `visible: false`. `invisibleCharacters.set(visible)` and `invisibleCharacters.toggle` show and hide them, and `invisibleCharacters.isVisible(state)` reports whether they show.

### Markdown marks

`markdownMarks({ delimiters?, show? })` shows the Markdown around marked text: bold reads `**bold**`, with dimmed asterisks. With `show: "at-caret"`, rather than the default `"always"`, they show only where the caret or selection touches marked text. `delimiters` maps a mark name to what is drawn around it (default `strong` `**`, `em` `*`, `code` `` ` ``, `strike` `~~`); other marks show nothing. Each is a `[data-slot="editor-markdown-mark"]` widget with a `data-edge` of `open` or `close`. They are decorations, so the document never changes.

### Lists

`list.continue` is the list's Enter: it starts the next item, or moves an empty one out a level. `list.continueOrLeave` takes an empty item out of every list instead, which suits a message box. Tab and Shift+Tab are core's `indent` and `outdent`.

### Links

`linkAt(state, range?)` returns `{ from, to, href }` for the link at the cursor, selection or `range`, or null. `link.set(href, { title? })` links the selected text, or changes the address of the link at the cursor, keeping its title unless given one. `link.remove` removes the link at the cursor, or every link in the selection. Each is one undo step.

To edit a link in a popover with ⌘K, use [`@editor-components/link-popover`](../link-popover/README.md).

Only http, https, mailto, tel and relative links are kept, in pasted HTML and in commands (`link.isSafeURL(url, options?)`, from `/link`). `link.normalizeHref(text)` turns typed text into an href. It adds `https://` to bare domains and `mailto:` to email addresses, keeps relative links, and returns null for anything else.

A web address (`https://…`, `http://…` or `www.…`) followed by a space becomes a link, without trailing punctuation. Backspace right after undoes it. Addresses in pasted text, outside code, become links too. `link({ autolink: false })` turns both off.

#### Pasting a link

A web address pasted over selected text links the text. Pasted with no selection, it goes in as a link, and a menu offers other forms: a mention, the plain link, a bookmark or an embed. Each form is a choice an extension adds to the `link.pasteChoice` facet. `mentions({ resolveLink })` adds Mention. `embed()` adds Bookmark, and Embed where a provider accepts the link, both only for a link alone on its line. With no choices, a pasted link is plain text.

```ts
import { link } from "@editor-components/extensions/link";

// A choice of your own: `command` says whether it applies (without dispatch) and makes it.
const quote = link.pasteChoice.of({
  kind: "quote",
  command: (link) => (state, dispatch) => {
    dispatch?.(state.tr.insertText(`“${link.url}”`, link.from, link.to));
    return true;
  },
});

link.pastedOf(state); // { from, to, url } until anything else changes the text or the selection
link.pasteChoicesOf(state); // ["mention", "bookmark", "quote", "link"]: what applies, then "link"
link.pasteAs("mention")(state, dispatch); // one undo step: undo gives the link back
```

`"link"` keeps the plain link, as Escape and typing do. The registry's `paste-menu` component shows the menu (Mention, URL, Bookmark, Embed). The arrow keys move, Enter picks, and the text keeps focus. Another peer's edit before the link moves it; an edit through it ends the choice.

### Blocks

To the block actions, a block is what people see as one: a list item rather than its first paragraph, a quote rather than its only paragraph. A block selection holds these blocks.

- `blockActions.rangeOf(state)` returns the blocks the selection is in, `{ from, to, parent, startIndex, endIndex }`. `blockActions.rangeAt(state, pos)` returns the block at `pos`.
- `blockActions.isFixed(node, parent)` reports a node that is fixed in place: a page's title, or a table's row or cell. A table itself is a block.
- `blockActions.moveUp`, `blockActions.moveDown`, `blockActions.duplicate` and `blockActions.remove` act on blocks and keep them selected. `blockActions.selectAt(pos)` selects one as a node.
- `blockActions.add(pos, { above })` adds an empty block beside one, as a handle's + does. Beside a list item, to-do or flat list item, it adds an unticked item of the same kind; beside anything else, a paragraph.

Each is one undo step. `useBlockHandle()` in `@editor-components/block-handle/react` builds a drag handle and block menu on these.

Each block extension adds its block types to the `blockType` facet (below): `paragraph` adds `"text"`, `heading` `"heading-1"` and its other levels, `list` and `flatList` `"bulleted-list"` and `"numbered-list"`, `checklist` `"to-do-list"`, `collapsibleList` `"toggle-list"`, `collapsibleHeading` `"toggle-heading-1"` to `"toggle-heading-4"`, `blockquote` `"quote"`, `callout` `"callout"` and `horizontalRule` `"divider"`. Each one's `turnInto` is made with `turnInto`, so it works from any block.

### Toggles

Toggle list items and toggle headings fold away the blocks under their first line. Folding lives in the editor's state, so it never edits the document. The toggle's arrow is labeled "Contents" and a to-do's box "Done"; both are [phrases](../core/README.md#phrases). `toggleFoldAt(pos)` and `isFolded(state, pos)` work on both kinds. ⌘Enter is the named command `toggleFold`, and a to-do's is `checklist.toggleChecked`. Change either with `.keys(keys)`; the `aria-keyshortcuts` follow.

A fold survives moving the toggle. Backspace or Delete at a toggle's edge joins the two lines that meet there, never the toggle with its neighbors. The line after a folded toggle joins its first line, never the folded content. Delete before a toggle selects it. Selecting text in a folded toggle unfolds it.

`collapsibleHeading.set({ level })` makes the block at the cursor a toggle heading. A heading takes its section with it: the blocks up to the next heading of its level or higher. Backspace at its start makes it a plain heading, followed by its contents. `collapsibleHeading.isActive(state, level?)` reports whether the cursor is in one.

### Colors

`color()` adds a `color` mark with two independent attributes, `color` and `background`. A value is stored as written: a palette name (`"red"`) or a CSS color (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). The package has no list of colors and doesn't validate values.

```ts fragment
setColor("#e03e3e")(view.state, view.dispatch); // a raw color, drawn as it is
color.setBackground("yellow")(view.state, view.dispatch); // a name, drawn from the app's palette
```

The default resolver passes CSS colors through and turns a name into `var(--editor-color-<name>)` or `var(--editor-background-<name>)`. Keywords such as `red` count as names. Colored text is a `<span>`, or a `<mark>` with a background, with `data-color`, `data-background` and a `style`. Pass `resolve` to draw values your own way. `colorOf(state)` and `backgroundOf(state)` return the selection's color, or null for none or a mix.

With `blocks`, those node types take the same two attributes: `color({ blocks: ["paragraph", "heading"] })`, then `color.setBlock({ background: "gray" })` and `color.blockOf(state)`.

The app provides the palette: names in menu order, each with a text color and a background, as one value or one per color scheme.

```ts fragment
const palette: Palette = {
  red: { color: "#e03e3e", background: { light: "#fdebec", dark: "#522e2a" } },
};
const css = color.paletteCSS(palette); // --editor-color-red and --editor-background-red, with light-dark()
```

The variables use `light-dark()`, so the surrounding `color-scheme` picks light or dark without script. Set the variables under your own selectors for more variants. The document never stores light or dark.

For HTML read outside the editor, write the values for one scheme: `htmlOf(doc, { serializer: color.serializer(doc.type.schema, { palette, scheme: "light" }) })`.

A pasted `<mark>` gets the `highlight` background that ⌘⇧H toggles: `"yellow"` unless `highlight` names another.

### Block types

The block types an editor offers come from the `blockType` facet, which each extension adds to: `heading()` adds each heading level, `table()` a table, `columns()` two to five columns. The `/` menu, Turn into and the toolbar's block menu all read `blockTypesOf(state)`. Adding an extension adds its blocks to every menu; removing it takes them out.

```ts
import { blockType, blockTypeOf, blockTypesOf } from "@editor-components/extensions/block-types";

blockTypesOf(state).map((type) => type.id); // ["text", "heading-1", …, "bulleted-list", "quote", "table"]
blockTypeOf(state)?.id;                      // "bulleted-list": the kind the selection is in

// Which node each makes: an app that names blocks its own way maps from the schema, not the ids.
blockTypesOf(state).map(({ node, attrs }) => [node, attrs]); // [["paragraph"], ["heading", { level: 1 }], …, ["bullet_list"]]

// A block of your own, offered by every menu.
blockType.of({ id: "chart", title: "Chart", group: "media", icon: "chart", node: "chart", insert: insertChart() });
```

| Field | What it is |
|---|---|
| `id` | The kind, the same whichever extension makes it: a nested list's bulleted list and a flat list's are both `"bulleted-list"`. Labels, icons and an order key on it. |
| `title`, `description` | Its name and a line on it, in English: phrases, which `blockTypesOf` translates by the state's `phrases` (and finds by the English title too). |
| `group` | Its kind, for a menu's sections: `"text"`, `"list"`, `"block"`, `"media"`, `"math"`, `"inline"`, `"layout"`. |
| `keywords`, `markdown`, `keys` | Other words it is found by, what typed at a line's start makes it (`"##"`), and the keys that make it (`"Mod-Alt-2"`). |
| `icon` | The icon's name in the app's own set (`"heading2"`). Packages draw no icons; the registry's `block-types` maps names to `editor-icons`. |
| `node`, `attrs` | The node it makes, by its schema name, and the attributes that tell it from others of that node: `heading` with `{ level: 1 }`, a flat list's `list` with `{ kind: "task" }`. Every type the packages add has a `node`; an entry of yours that only runs a command (opens the `@` menu) may leave it out. |
| `insert` | What `/` runs to insert one. Without it, `/` runs `turnInto`. |
| `turnInto` | What "Turn into" runs: the selected blocks become this kind, from any block. Without it, "Turn into" doesn't offer it. |
| `isActive(state)` | Whether the selection is in one. |

`blockTypesOf` always lists Text first (`id: "text"`, node `paragraph`) when the schema has a `paragraph` that no extension gave a type, as in a CRDT binding's schema. So Turn into can always go back to plain text. `paragraph` adds its own entry, with its key, in that place.

`blockTypeOf(state, types?)` returns the block type the selection is in. A list item's line is the list, and a toggle heading's heading is the toggle heading. In a quote, a heading is the heading and a paragraph is the quote.

`turnInto(command, { into?, children? })` makes a block command work from any block, in one undo step. A list item's or toggle heading's first line leaves it first, its children moving one level out. A block in a quote or callout stays in it. Then `command` makes the new type.

With `children`, a wrapping command (a list, a quote, a toggle heading) takes the children too. `into` names the wrapper it makes, so a block already in one stays: turning a quote into a quote does nothing. A flat list item or toggle heading changes kind or level in place. `turnInto(heading.set({ level: 1 }))` makes a bulleted item a top-level heading. `turnInto(list.toggleOrdered, { into: "ordered_list", children: true })` makes it a numbered item that keeps its nested items and its block id.

Every block keeps its id and the attributes both types share. `setBlockTypeKeepingAttrs(name, attrs)` is `setBlockType` that keeps them, for your own block types. `command(state)` without `dispatch` reports whether it can run. `hasTitle(wrapper)` reports whether a wrapper's first block is its title, with the rest as its children: a list item, a flat list item or a toggle heading.

### Block widths

On a page, a block can be wider than the text column. `blockWidth({ type, widths })`, from `@editor-components/extensions/block-width`, adds a `layout` attribute (`null`, `"wide"` or `"full"`) to top-level blocks of a type, shown as `data-layout`. `blockWidth.set(width, pos?)` sets it, on the selection's block by default, and `blockWidth.widthOf(node)` reads it. `@editor-components/page/styles.css` places the blocks on the page's grid.

### Pasting from another editor

`clipboard` reads another editor's own block format before its HTML, through a reader in `clipboard.sourceReader`. Notion's block JSON is `clipboard.sourceReader.of(blockJSON)` from `/clipboard/block-json`:

```ts
import { union } from "@editor-components/core";
import { clipboard } from "@editor-components/extensions/clipboard";
import { blockJSON } from "@editor-components/extensions/clipboard/block-json";

const pasting = union(clipboard(), clipboard.sourceReader.of(blockJSON));
```

Each Notion block becomes the matching node. A block whose node the schema lacks becomes its text, such as an equation's TeX. Parsers are typed by `JSONBlock` and `JSONBlockContext`. To read a block type your own way, ahead of the source's parser, use `clipboard.blockParser` and `clipboard.inlineParser` from `/clipboard`.

```ts
import { clipboard } from "@editor-components/extensions/clipboard";
import "@editor-components/extensions/clipboard/block-json";

const quotes = clipboard.blockParser.of({
  source: "blockJSON",
  type: "quote",
  toHTML: (block, ctx) => [ctx.el("blockquote", { "data-node": "pull_quote" }, ...ctx.words(block)), ...ctx.children(block)],
});
```

`clipboard.inlineParser.of({ source, annotation, toHTML })` parses an inline placeholder, such as Notion's `"d"` for a date or `"e"` for an equation. The highest-precedence parser for a type is used.

To add a source, extend `PasteSources` and add a reader to `clipboard.sourceReader`. A reader has the clipboard type its data uses and `toHTML(data, doc, state)`. `toHTML` writes each block through `clipboard.parsersOf(state, source)`, and returns null when the data isn't its own. On paste, the first reader by precedence that finds its type and reads the data wins.

```ts
import type { PastedBlock, PastedBlockContext } from "@editor-components/extensions/clipboard";
import { clipboard } from "@editor-components/extensions/clipboard";

interface WikiBlock extends PastedBlock {
  markup: string;
}
declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    wiki: { block: WikiBlock; context: PastedBlockContext<WikiBlock> };
  }
}

const wiki = clipboard.sourceReader.of({
  source: "wiki",
  type: "text/x-wiki-blocks",
  toHTML: (data, doc, state) => writeWiki(JSON.parse(data), doc, clipboard.parsersOf(state, "wiki")),
});
```

### Files pasted and dropped

`filePasteHandler.of(handler)` and `fileDropHandler.of(handler)` receive files pasted into the editor or dropped on it from outside, before ProseMirror's own handling. Handlers run highest precedence first until one returns true, which prevents a drop's default. A drop handler also gets `pos`, the position under the pointer:

```ts
import { union } from "@editor-components/core";
import { fileDropHandler, filePasteHandler } from "@editor-components/extensions/files";

const attachments = union(
  filePasteHandler.of(({ view, files }) => attach(view, files, view.state.selection.from)),
  fileDropHandler.of(({ view, files, pos }) => attach(view, files, pos)),
);
```

Pastes without files, and drags within the editor, never reach them. `@editor-components/media` receives files this way. `formatFileSize(bytes)` formats a size for people: `8 B`, `2.5 KB`, `3 MB`.

### Scrolling

`scrollerOf(element, { overflowing? })`, from `@editor-components/extensions/scroller`, returns the nearest ancestor that scrolls vertically, or null for the page. With `overflowing`, it returns only one whose content overflows.

## License

MIT.

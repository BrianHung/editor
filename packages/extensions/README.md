# @editor-components/extensions

Nodes, marks, keys and input rules for `@editor-components/core`, one extension per feature.

## Installation

```bash
npm install @editor-components/extensions @editor-components/core
```

For every feature at once, with code blocks, use [`@editor-components/basic`](../basic/README.md).

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBold, toggleBold } from "@editor-components/extensions/bold";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineHistory } from "@editor-components/extensions/history";
import { defineLink } from "@editor-components/extensions/link";
import { defineList } from "@editor-components/extensions/list";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineText } from "@editor-components/extensions/text";

const extension = union(defineDoc(), defineText(), defineParagraph(), defineList(), defineBold(), defineLink(), defineHistory());

toggleBold(view.state, view.dispatch);
```

Each extension is imported from its own entry point, `@editor-components/extensions/bold`, `/list`, `/link`; the package has no root entry, so importing one feature never loads the others. A command that takes no arguments is the ProseMirror `Command` itself (`toggleBold`); one that does is a creator that returns one (`setHeading({ level: 2 })`). Tables are in [`@editor-components/table`](../table/README.md).

The marks' and lists' toggles are named commands with their keys: `toggleStrike.bind(["Mod-Shift-x"])` moves one, and `keysOf(state, toggleBold)` names its keys for a tooltip, so the tooltip names the key the editor has. `defineBold({ delimiters: ["**", "*"] })` with `defineItalic({ delimiters: ["_"] })` makes `*bold*` and `_italic_` as you type, as chat apps write them.

Node and mark names are ProseMirror's: `paragraph`, `heading`, `bullet_list`, `list_item`, `code_block`, `strong`, `em`. Lists and toggle lists hold `list_item` nodes of `paragraph`s, so use toggle lists with `defineParagraph()` and `defineList()`. A to-do is a `checklist_item` block of its own. `defineBasicExtension({ lists: "flat" })` uses flat lists instead: one `list` node per item, of any kind, holding any blocks ([prosemirror-flat-list](https://github.com/ocavue/prosemirror-flat-list)).

| Extension | What it adds |
|---|---|
| `defineHeading` | Levels 1–6, each with its own size; `#`–`####` then space (up to `levels`, 4 by default as in Notion, at most 6); ⌘⌥1–⌘⌥4 |
| `defineParagraph` | The default block; ⌘⌥0 |
| `defineList` | `-`, `*`, `1.` then space; ⌘⇧8, ⌘⇧7; Tab and Shift+Tab nest, as core's `indent` and `outdent` |
| `defineChecklist` | `[]` then space; ⌘Enter or a click on the box ticks, in an editable editor |
| `defineToggleList` | `>` then space; ⌘Enter folds |
| `defineFlatList` | In place of the three above: `-`, `1.`, `[]` and `>` then space make an item of that kind; Tab and Shift+Tab nest, as core's `indent` and `outdent` (`outdent` does nothing at the top level); Shift+Tab on a block in an item's body takes the blocks after it under it as a `"plain"` item, a block with blocks under it and no marker, which Tab, Shift+Tab, Enter and Backspace make its line again once nothing is under it (one left so otherwise, by a range deleted over its body or a merge, is drawn and written as its line); ⌘⇧8, ⌘⇧7; ⌘Enter ticks a to-do or folds a toggle; `toggleList({ kind })` |
| `defineToggleHeading` | `>` then space at the start of a heading; ⌘Enter folds; Backspace at its start makes it a plain heading |
| `defineBlockquote` | `>` then space, or `"` with `trigger: '"'`; ⌘⇧9 |
| `defineCallout` | Blocks in a tinted box with an emoji; `toggleCallout` |
| `defineHorizontalRule` | `---` |
| `defineHardBreak` | Shift+Enter |
| `defineBold`, `defineItalic`, `defineUnderline`, `defineStrike`, `defineCode` | ⌘B, ⌘I, ⌘U, ⌘⇧S or ⌘⇧X, ⌘E; `**`, `*` or `_`, `~~`, `` ` `` |
| `defineSubscript`, `defineSuperscript` | ⌘, and ⌘.; each takes the other off |
| `defineColor` | Text and background colors; ⌘⇧H (`toggleHighlight`) toggles a background |
| `defineLink` | Links; a URL pasted over selected text links it; a web address typed and followed by a space becomes one; where the text can't be edited (the `"comment"` and `"view"` modes), a click opens a link in a new tab |
| `defineHistory` | ⌘Z, ⌘⇧Z and ⌘Y. `undo` and `redo` are core's commands; with `defineHistory` they run prosemirror-history's. `group` says what one undo takes back: `"nearby"` (the default) quick edits at one place, `"burst"` every quick edit wherever it is, `"typing"` quick typing alone with every other edit a step of its own, `"word"` a word typed at a time. (Backspace right after a Markdown shortcut takes it back without it: that is core's, with the input rules.) |
| `defineBlockKeys` | Tab stays in the page, Backspace at the start of a block makes it text before it joins, ⌘A selects the block and then everything; `keepFirstHeading` and `tabNests` |
| `defineBlockActions` | ⌘⇧↑ and ⌘⇧↓ (or ⌥⇧↑ and ⌥⇧↓) move the blocks the selection is in; ⌘D duplicates them. The keys are the named commands `moveBlockUp`, `moveBlockDown` and `duplicateBlock`: move one with `duplicateBlock.bind(["Mod-Shift-d"])` |
| `defineBaseKeymap` | ProseMirror's own keys, after every extension's: Enter splits, Backspace joins. Backspace's and Delete's other keys (⌘Backspace, Shift-Backspace, ⌘Delete, and on macOS Ctrl-h, Alt-Backspace and Ctrl-d) run `deleteBackward` and `deleteForward`, so they reach the same handlers |
| `defineSelectionSync` | Input right after a click (`beforeinput`, as Android types) acts where you clicked; keys already do |
| `defineCompositionSpan` | Keeps an empty span after the cursor while an input method composes, so Safari doesn't delete an empty block with `position: relative` (a toggle's first line, a table cell) when the composition ends ([prosemirror-safari-ime-span](https://github.com/ocavue/prosemirror-safari-ime-span)) |
| `defineInactiveSelection` | Selected text stays shaded while focus is in a popover or menu |
| `defineDropIndicator` | Shows where a drag will drop. Dragged blocks get a line between blocks ([prosemirror-drop-indicator](https://github.com/prosekit/prosemirror-drop-indicator)), placed at any depth and only where they fit; text and files get ProseMirror's drop cursor. Drawn as `[data-slot="editor-drop-indicator"]` and `.editor-drop-cursor` with the `--editor-drop-indicator-*` tokens |
| `defineGapCursor` | The arrows and a click reach the places between blocks that hold no text, such as before an image or table that starts the page; typing there starts a paragraph. Drawn as `.ProseMirror-gapcursor` |
| `defineClickBelow` | A click below the last block puts the cursor in an empty text block at the end, adding one unless the last block is one |
| `defineTextAlign` | Left, center, right and justified; ⌘⇧L, ⌘⇧E, ⌘⇧R, ⌘⇧J. Opt-in |
| `defineTrailingNode` | An empty paragraph after a last block that isn't one. Opt-in |
| `definePlaceholder` | Text on an empty block, as `data-placeholder`, and the editor's `aria-placeholder` while the document is empty; `decoration: false` keeps only the `aria-placeholder`, for an app that draws its own. Opt-in |
| `defineFocusMode` | Every block but the one with the cursor fades; `setFocusMode(on)` and `toggleFocusMode`. Opt-in |
| `defineMarkdownMarks` | The Markdown around marked text kept in sight (`**bold**`, `*italic*`, `` `code` ``, `~~struck~~`), as decorations only; `delimiters` by mark name, `show: "at-caret"` only around the text being edited. Opt-in. See [Markdown marks](#markdown-marks) |
| `defineInvisibleCharacters` | Spaces as ·, line breaks as ¬ and each paragraph's end as ¶, as decorations only; `setInvisibleCharacters(visible)`, `toggleInvisibleCharacters`, `isInvisibleCharacters(state)`. Opt-in. See [Invisible characters](#invisible-characters) |
| `defineTypography` | Smart quotes and apostrophes, `--` —, `...` …, `->` →, `<-` ←, `>=` ≥, `<=` ≤, `!=` ≠, `+/-` ±, `(c)` ©, `(r)` ®, `(tm)` ™, `1/2` ½, `1/4` ¼, `3/4` ¾; each group off with an option; `<<` «, `2x3` 2×3 and `^2` ² on with theirs. Opt-in. See [Typography](#typography) |

Pasting Markdown, and Markdown in and out, are [`@editor-components/markdown`](../markdown/README.md). Each feature's Markdown rule is in `@editor-components/extensions/markdown`: `defineExtensionsMarkdown()` adds all of them.

`defineBasicExtension({ blockquote: { trigger: ">" } })` gives `> ` to quotes, as Markdown does, and none to toggle lists; by default `" ` makes a quote and `> ` a toggle list.

### Typography

`defineTypography({ rules? })` replaces what you type with its typographic character, as Tiptap's Typography does, through prosemirror-inputrules (its own `smartQuotes` and `ellipsis`). Never in a code block or inline code. Backspace right after a replacement takes it back, as it does any input rule's (core's `defineInputRule` binds it once), with or without `defineHistory`. None runs while an IME composes; each runs on what the IME gave once it ends, and only on ASCII signs and digits, so full-width ones typed in Chinese or Japanese stay. The groups Notion has are on unless their option is `false`:

| Rule | Typed | Becomes |
|---|---|---|
| `"quotes"` | `"` `'` | “ ” ‘ ’, opening at the start of a block and after a space, a bracket, a quote, a dash, a line break or CJK punctuation (`他说：“`, `（“`); straight after a CJK letter, opening unless one is open (`他说“你好”`); closing elsewhere, so an apostrophe is ’, and ’90s |
| `"dashes"` | `--` | —, once the next character isn't another `-`, so `---` still makes a divider |
| `"ellipsis"` | `...` | … |
| `"arrows"` | `->` `<-` | → ← |
| `"math"` | `>=` `<=` `!=` `+/-` | ≥ ≤ ≠ ± |
| `"symbols"` | `(c)` `(r)` `(tm)` | © ® ™, in either case |
| `"fractions"` | `1/2` `1/4` `3/4` | ½ ¼ ¾, as a word of their own once a space follows, so 1/2/2026 stays |

Three more, which Notion doesn't have, are made only when `rules` has them:

| Rule | Typed | Becomes |
|---|---|---|
| `"guillemets"` | `<<` `>>` | « » |
| `"multiplication"` | `2x3` `4 x 4` | 2×3 4 × 4, as the second number's first digit is typed, with a space on both sides of the `x` or neither. Never in a word (`a2x3`, `v1x2`) or a hex number (`0x1F`); after Han, kana or Hangul, which have no spaces, a number is a word of its own (`尺寸2×3`) |
| `"superscripts"` | `^2` `^3` | ² ³ |

`defineTypography({ rules: defaultTypographyRules.filter((rule) => rule !== "quotes" && rule !== "symbols") })` keeps straight quotes and `(c)`; `defineTypography({ rules: [...defaultTypographyRules, "guillemets", "multiplication", "superscripts"] })` adds the rest of Tiptap's. Notion, measured on a scratch page, replaces quotes, `--` (at once, on the second dash), `...`, the arrows, ≥, ≤ and ≠, but not ±, ©, ®, ™ or fractions, and its Backspace deletes the replacement rather than taking it back.

### Invisible characters

`defineInvisibleCharacters({ visible? })` shows what is otherwise blank, as Tiptap's InvisibleCharacters does: each space as ·, each line break (`hard_break`, or whichever node is the schema's `linebreakReplacement`) as ¬ and the end of each text block as ¶. They are decorations, so the document, the selection and what is copied never change. Each is a `[data-slot="editor-invisible-character"]` with a `data-kind` of `space`, `break` or `paragraph`; `@editor-components/extensions/styles.css` draws its glyph with CSS in `--editor-invisible-characters-color` (unset, falling back to `--editor-placeholder`, then `--editor-muted`). A transaction maps them, and redraws only the text blocks it wrote; one that only changes marks or attributes redraws none, and another peer's edit that y-prosemirror brings in as the whole document replaced redraws only the block it changed (core's `changedMapping`).

### Markdown marks

`defineMarkdownMarks({ delimiters?, show? })` keeps the Markdown that marks text in sight, as a plain-text composer does: bold reads `**bold**`, still bold, with the asterisks dimmed. With `show: "at-caret"` they show only around the marked runs the caret is in or beside, or the selection touches, as a composer that hides its Markdown until you edit it does; `"always"` is the default. `delimiters` maps a mark's name to what is drawn before and after each run of it (default `strong` `**`, `em` `*`, `code` `` ` ``, `strike` `~~`); a mark it leaves out shows none. Nested marks nest their delimiters as Markdown writes them. Each is a `[data-slot="editor-markdown-mark"]` widget with a `data-edge` of `open` or `close`, in `--editor-markdown-marks-color` (unset, falling back to `--editor-muted`); the document, the selection, what is copied and what serializes never change. Shown always, a transaction maps them and redraws only the text blocks it touched; at the caret, they are drawn for the one or two text blocks the selection is in.

A space each is an element, so a long document (past about 10,000 positions, a few screens of text) is drawn only on screen and as much again either side, at least 2,000 positions. The editor measures what is on screen (`posAtCoords` at the top and bottom of the window) once a frame after a scroll, a resize or an edit, and draws more only when what is on screen isn't drawn yet. An editor with no layout to measure, as in a test's DOM, draws the whole document. On a document of 100,000 words, this takes making the state from 226 ms to what it costs without them, a keystroke from 0.48 to 0.05 ms, and another peer's keystroke through y-prosemirror from 181 to 0.2 ms.

They show from the start unless `visible: false`. `setInvisibleCharacters(visible)` and `toggleInvisibleCharacters` show and hide them, and `isInvisibleCharacters(state)` says whether they show.

### Lists

`continueList` is the list's Enter: it starts the next item, or moves an empty one out a level. `continueOrLeaveList` takes an empty one out of every list instead, as a chat box's Enter does. Its Tab and Shift+Tab are core's `indent` and `outdent`.

### Links

`linkAt(state, range?)` returns `{ from, to, href }` for the link around the cursor or selection, or around `range`, or null. `setLink(href, { title? })` links the selected text, or points the whole link around the cursor somewhere else, keeping its title unless given one. `removeLink` takes off the whole link around the cursor, or every link in the selection. Each is one undo step.

Editing a link in a popover, with ⌘K, is [`@editor-components/link-popover`](../link-popover/README.md).

Only http, https, mailto, tel and relative links are kept, in pasted HTML and in commands (`isSafeURL(url, options?)`, from `/link`). `normalizeHref(text)` turns what someone typed into an href: it adds `https://` to bare domains and `mailto:` to email addresses, keeps relative links, and returns null for anything else.

A web address typed and followed by a space, `https://…`, `http://…` or `www.…`, becomes a link without the punctuation after it; Backspace right after takes it back. So does one in pasted text, outside code. `defineLink({ autolink: false })` turns both off.

#### Pasting a link

Pasted over selected text, a web address links the text. Pasted over no selection it goes in as a link, and, as in Notion, a menu under it offers what else it can be: a mention of its page, the link as it is, a bookmark or an embed. Each of those is a choice another extension adds to the `pasteLinkChoices` facet, so the menu offers only what the editor has: `defineMentions({ resolveLink })` adds Mention, and `defineEmbed()` adds Bookmark, and Embed where a provider takes the link, both only for a link alone on its line. With no choice added, a pasted link is plain text.

```ts
import { pasteLinkAs, pasteLinkChoices, pasteLinkChoicesOf, pastedLinkOf } from "@editor-components/extensions/link";

// A choice of your own: `command` says whether it applies (without dispatch) and makes it.
const quote = pasteLinkChoices.of({
  kind: "quote",
  command: (link) => (state, dispatch) => {
    dispatch?.(state.tr.insertText(`“${link.url}”`, link.from, link.to));
    return true;
  },
});

pastedLinkOf(state); // { from, to, url } until anything else changes the text or the selection
pasteLinkChoicesOf(state); // ["mention", "bookmark", "quote", "link"]: what applies, then "link"
pasteLinkAs("mention")(state, dispatch); // one undo step: undo gives the link back
```

`"link"` keeps the link as it is, as Escape and typing on do. The registry's `paste-menu` is the menu, in Notion's order (Mention, URL, Bookmark, Embed), on Autocomplete Menu: the arrows move, Enter picks, and the text keeps focus. Another peer's edit before the link moves it; one through it ends the choice.

### Blocks

A block, to the block actions, is what a person sees as one: a list item rather than its first paragraph, and a quote rather than its only paragraph. Whole blocks selected as such, as a block selection holds them, are those blocks. `blockRangeOf(state)` returns the blocks the selection is in, `{ from, to, parent, startIndex, endIndex }`, and `blockRangeAt(state, pos)` the block starting at `pos`. `isFixed(node, parent)` says a node is fixed in place rather than a block: a page's title, or a table's row or cell (a table itself is a block). `moveBlockUp`, `moveBlockDown`, `duplicateBlock` and `deleteBlock` act on them and keep the selection with them, `selectBlockAt(pos)` selects one as a node, and `addBlock(pos, { above })` adds an empty block beside one, as a handle's + does: another item beside a list item, to-do or flat list item, of its kind and unticked, and a paragraph beside anything else. Each is one undo step. `@editor-components/block-handle/react`'s `useBlockHandle()` builds a drag handle and block menu on these.

Each block extension adds its kinds of block to the `blockTypes` facet (below), with the words, keys, Markdown and commands a `/` menu, "Turn into" and a toolbar's block menu need: `defineParagraph` adds `"text"`, `defineHeading` `"heading-1"` and the other levels it offers, `defineList` and `defineFlatList` `"bulleted-list"` and `"numbered-list"`, `defineChecklist` `"to-do-list"`, `defineToggleList` `"toggle-list"`, `defineToggleHeading` `"toggle-heading-1"` to `"toggle-heading-4"`, `defineBlockquote` `"quote"`, `defineCallout` `"callout"` and `defineHorizontalRule` `"divider"`. Each one's `turnInto` is made with `turnInto`, so it works from any block.

### Toggles

A toggle list's items and toggle headings fold away the blocks under their first line. The arrow before the first line is a button named "Contents"; pass `labels: { toggle }` to `defineToggleList` or `defineToggleHeading` to name it in another language. A to-do's box is named "Done", and `defineChecklist({ labels: { checkbox } })` renames it. Whether a toggle is folded belongs to the reader, not the document: it is kept in the editor's state, so folding never edits the content. `toggleFoldAt(pos)` and `isFolded(state, pos)` work on both. ⌘Enter is the named command `toggleFold`, and a to-do's is `toggleChecked`: move either with `.bind(keys)`, and the arrow's and the line's `aria-keyshortcuts` say the keys bound. A fold is kept when its toggle is moved or lifted out of a list whole, and Backspace or Delete at a toggle's edge joins the two lines that meet there, never the toggle with the blocks beside it: the line after a toggle joins its last line in sight (a folded toggle's first line, never what is folded away), and Delete before a toggle selects it. `setToggleHeading({ level })` makes the block at the cursor a toggle heading; a heading brings its section, the blocks up to the next heading of its level or higher. Backspace at its start makes it a plain heading, followed by what was inside, and `isToggleHeading(state, level?)` reports whether the cursor is in one. Selecting text in a folded toggle unfolds it.

### Colors

`defineColor()` gives text a `color` mark with two attributes, `color` and `background`, each set on its own. A value is stored as written: a palette's name (`"red"`) or a CSS color (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). The package has no list of colors and checks values against none.

```ts
setColor("#e03e3e")(view.state, view.dispatch); // a raw color, drawn as it is
setBackground("yellow")(view.state, view.dispatch); // a name, drawn from the app's palette
```

A resolver turns a value into CSS. The default passes CSS colors through and makes a name `var(--editor-color-<name>)` or `var(--editor-background-<name>)`. CSS keywords such as `red` count as names; write a raw color as a hex or a function. The text is written as a `<span>`, or a `<mark>` when it has a background, with `data-color`, `data-background` and the resolved `style`. Pass `resolve` to draw values your own way. `colorOf(state)` and `backgroundOf(state)` return the selection's, or null when there is none or a mix.

With `blocks`, those node types take the same two attributes: `defineColor({ blocks: ["paragraph", "heading"] })`, then `setBlockColor({ background: "gray" })` and `blockColorOf(state)`.

A palette is data the app brings: names in the order a menu lists them, each with a text color and a background, one value or one for each scheme.

```ts
const palette: Palette = {
  red: { color: "#e03e3e", background: { light: "#fdebec", dark: "#522e2a" } },
};
const css = paletteCSS(palette); // --editor-color-red and --editor-background-red, with light-dark()
```

The variables use `light-dark()`, so the `color-scheme` where the text is drawn picks light or dark with no script. Set the variables under your own selectors for more variants. Light and dark are never stored in the document.

For HTML read outside the editor, write the values out for one scheme: `getHTML(doc, { serializer: colorSerializer(doc.type.schema, { palette, scheme: "light" }) })`.

A pasted `<mark>` gets `defineColor`'s `highlight` background, the one ⌘⇧H toggles: `"yellow"` unless `highlight` names another.

### Block types

The kinds of block an editor offers are a facet, `blockTypes`, that each extension adds its own to: `defineHeading()` adds a heading of each level it offers, `defineTable()` a table, `defineColumns()` two to five columns. A `/` menu, a block's "Turn into" and a toolbar's block menu all read `blockTypesOf(state)`, so adding an extension adds its blocks to every menu, and removing one takes them out.

```ts
import { blockTypeOf, blockTypes, blockTypesOf } from "@editor-components/extensions/block-types";

blockTypesOf(state).map((type) => type.id); // ["text", "heading-1", …, "bulleted-list", "quote", "table"]
blockTypeOf(state)?.id;                      // "bulleted-list": the kind the selection is in

// Which node each makes: an app that names blocks its own way maps from the schema, not the ids.
blockTypesOf(state).map(({ node, attrs }) => [node, attrs]); // [["paragraph"], ["heading", { level: 1 }], …, ["bullet_list"]]

// A block of your own, offered by every menu.
blockTypes.of({ id: "chart", title: "Chart", group: "media", icon: "chart", node: "chart", insert: insertChart() });
```

| Field | What it is |
|---|---|
| `id` | The kind, the same whichever extension makes it: a nested list's bulleted list and a flat list's are both `"bulleted-list"`. Labels, icons and an order key on it. |
| `title`, `description` | Its name and a line on it, in English. The registry's `block-types` replaces them with `BlockTypeLabels`. |
| `group` | Its kind, for a menu's sections: `"text"`, `"list"`, `"block"`, `"media"`, `"math"`, `"inline"`, `"layout"`. |
| `keywords`, `markdown`, `keys` | Other words it is found by, what typed at a line's start makes it (`"##"`), and the keys that make it (`"Mod-Alt-2"`). |
| `icon` | The icon's name in the app's own set (`"heading2"`). Packages draw no icons; the registry's `block-types` maps names to `editor-icons`. |
| `node`, `attrs` | The node it makes, by its schema name, and the attributes that tell it from others of that node: `heading` with `{ level: 1 }`, a flat list's `list` with `{ kind: "task" }`. Every type the packages add has a `node`; an entry of yours that only runs a command (opens the `@` menu) may leave it out. |
| `insert` | What `/` runs to insert one. Without it, `/` runs `turnInto`. |
| `turnInto` | What "Turn into" runs: the selected blocks become this kind, from any block. Without it, "Turn into" doesn't offer it. |
| `isActive(state)` | Whether the selection is in one. |

`blockTypesOf` always has Text (`id: "text"`, node `paragraph`), first, when the schema has a `paragraph` that no extension gave a type, as a CRDT binding's schema does without `defineParagraph`: "Turn into" can always go back to plain text. `defineParagraph` adds its own, with its key, in its place.

`blockTypeOf(state, types?)` is the kind the selection is in: the list whose item's line it is (not the paragraph in it), a toggle heading's heading as the toggle heading, a heading in a quote as the heading, and a paragraph in a quote as the quote.

`turnInto(command, { into?, children? })` makes a block command work from any block, as each block type's `turnInto` does. A block whose text is a list item's or toggle heading's first line leaves it, with its children following it one level out and the items around it staying in their list; a block in a quote or callout leaves it alone. Then `command` makes it the new kind, all in one undo step. With `children`, a command that wraps (a list, a quote, a toggle heading) takes the children in too; `into` names the wrapper it makes, so a block already in one stays: Turn into a quote, bulleted list or other kind a block already is does nothing, rather than toggling it off, and a flat list's item or toggle heading takes the new kind or level where it is. `turnInto(setHeading({ level: 1 }))` makes a bulleted item a top-level heading, and `turnInto(toggleOrderedList, { into: "ordered_list", children: true })` makes it a numbered item that keeps its nested items: an item turned into another kind of list stays where it is, the list split around it and changed, so the item and its block id are kept. Every block keeps its id, as the commands that change a textblock's type keep the attributes both types have; `setBlockTypeKeepingAttrs(name, attrs)` is that command, prosemirror-commands' `setBlockType` keeping them, for a block type of your own. A dry run, `command(state)`, says whether it can run, for a menu's enabled state. `hasTitle(wrapper)` says whether a wrapper's first block is its title, with what follows as its children (a list item, a flat list's item, a toggle heading), as Turn into and the block actions read it.

### Block widths

On a page (`@editor-components/page`), a block can sit wider than the text column. `@editor-components/extensions/block-width` is where code blocks, rows of columns, embeds and media each declare it, and `@editor-components/page/styles.css` reads the one attribute they share. `defineBlockWidth({ type, widths })` lets top-level blocks of a type do so: it adds a `layout` attribute, `null` (in the column), `"wide"` or `"full"`, written and read as `data-layout`, and puts `data-layout` on the block's element whatever draws it (a node view too). `setBlockWidth(width, pos?)` sets it, on the selection's block by default, and `blockWidthOf(node)` reads it. Each package declares its own blocks; `@editor-components/page/styles.css` places them on the page's grid.

### Pasting from another editor

`defineClipboard` reads another editor's own clipboard format for blocks before its HTML, through a reader in `pasteSourceReaders` for each. Notion's, its blocks as JSON, is `defineNotionPaste()` from `/clipboard/notion`, beside `defineClipboard`:

```ts
import { union } from "@editor-components/core";
import { defineClipboard } from "@editor-components/extensions/clipboard";
import { defineNotionPaste } from "@editor-components/extensions/clipboard/notion";

const clipboard = union(defineClipboard(), defineNotionPaste());
```

It writes each kind of Notion's block as the HTML this editor writes for its node (a to-do, a toggle, a callout, code in its language, an equation, a date mention), which that node's own parse rules read, so a kind whose node the schema has becomes it, and one whose node it hasn't is its words: an equation's TeX, a date's day. A source is a key of `PasteSources`, an interface its entry merges itself into, and a parser is typed by its source's block and what it writes with (`NotionBlock`, `NotionBlockContext`). Two facets from `/clipboard` read a kind your own way, ahead of the source's: `pastedBlockParsers` and `pastedInlineParsers`.

```ts
import { pastedBlockParsers } from "@editor-components/extensions/clipboard";
import "@editor-components/extensions/clipboard/notion";

const quotes = pastedBlockParsers.of({
  source: "notion",
  type: "quote",
  toHTML: (block, ctx) => [ctx.el("blockquote", { "data-node": "pull_quote" }, ...ctx.words(block)), ...ctx.children(block)],
});
```

`pastedInlineParsers.of({ source, annotation, toHTML })` parses an inline placeholder (Notion's `"d"` a date, `"e"` an equation) from its argument. The highest-priority parser of a source's kind is the one used.

A source of your own is a key merged into `PasteSources` and a reader in `pasteSourceReaders`: the clipboard type its data is on, and `toHTML(data, doc, state)`, which writes each block through `parsersOf(state, source)` and returns null when the data isn't its. On a paste, the first reader by priority whose type is on the clipboard and that reads it wins.

```ts
import type { PastedBlock, PastedBlockContext } from "@editor-components/extensions/clipboard";
import { parsersOf, pasteSourceReaders } from "@editor-components/extensions/clipboard";

interface WikiBlock extends PastedBlock {
  markup: string;
}
declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    wiki: { block: WikiBlock; context: PastedBlockContext<WikiBlock> };
  }
}

const wiki = pasteSourceReaders.of({
  source: "wiki",
  type: "text/x-wiki-blocks",
  toHTML: (data, doc, state) => writeWiki(JSON.parse(data), doc, parsersOf(state, "wiki")),
});
```

### Files pasted and dropped

`defineFilePasteHandler(handler)` and `defineFileDropHandler(handler)` give files pasted into the editor, or dropped on it from outside, to `handler`, before ProseMirror's own paste and drop. Handlers run highest priority first until one returns true; a drop one took has its default prevented. A drop's handler also gets `pos`, the position under the pointer:

```ts
import { union } from "@editor-components/core";
import { defineFileDropHandler, defineFilePasteHandler } from "@editor-components/extensions/files";

const attachments = union(
  defineFilePasteHandler(({ view, files }) => attach(view, files, view.state.selection.from)),
  defineFileDropHandler(({ view, files, pos }) => attach(view, files, pos)),
);
```

A paste with no files, and a drag that moves content inside the editor, never reach them. `@editor-components/media` takes its files this way. `formatFileSize(bytes)` gives a file's size as people read it: `8 B`, `2.5 KB`, `3 MB`.

### Scrolling

`scrollerOf(element, { overflowing? })`, from `@editor-components/extensions/scroller`, is the nearest element above that scrolls vertically, or null for the page; with `overflowing`, only one whose content overflows it.

## License

MIT.

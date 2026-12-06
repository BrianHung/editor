# @editor-components/extensions

Nodes, marks, keys and input rules for `@editor-components/core`, one extension per feature.

## Installation

```bash
npm i @editor-components/extensions @editor-components/core @editor-components/code-block
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBold, defineDoc, defineHistory, defineLink, defineList, defineParagraph, defineText, toggleBold } from "@editor-components/extensions";

const extension = union(defineDoc(), defineText(), defineParagraph(), defineList(), defineBold(), defineLink(), defineHistory());

toggleBold()(view.state, view.dispatch);
```

`defineBasicExtension()` includes every block and mark in this package, the gap cursor (`defineGapCursor`) and a click below the last block (`defineClickBelow`); alignment (`defineTextAlign`), a trailing paragraph (`defineTrailingNode`), callouts (`defineCallout`) and placeholders (`definePlaceholder`) are opt-in. Each extension is also its own entry point: `@editor-components/extensions/bold`, `/list`, `/link`. Commands are creators that return a ProseMirror `Command`: `toggleBold()`, `setHeading({ level: 2 })`. Tables are in [`@editor-components/table`](../table/README.md).

Node and mark names are ProseMirror's: `paragraph`, `heading`, `bullet_list`, `list_item`, `code_block`, `strong`, `em`. Lists and toggle lists hold `list_item` nodes of `paragraph`s, so use toggle lists with `defineParagraph()` and `defineList()`. A to-do is a `checklist_item` block of its own.

| Extension | Shortcuts |
|---|---|
| Heading | Levels 1–6, each with its own size; `#`–`###` then space (up to `levels`, at most 6); ⌘⌥1–⌘⌥3 |
| Paragraph | ⌘⌥0 |
| Lists | `-`, `*`, `1.` then space; ⌘⇧8, ⌘⇧7; Tab and Shift+Tab nest |
| To-do | `[]` then space; ⌘Enter or a click on the box toggles, in an editable editor |
| Toggle list | `>` then space; ⌘Enter folds |
| Toggle heading | `>` then space at the start of a heading; ⌘Enter folds; Backspace at its start makes it a plain heading |
| Quote | `>` then space, or `"` with `defineBlockquote({ trigger: '"' })`, as `defineBasicExtension` has it; `defineBasicExtension({ quote: ">" })` gives `>` to quotes and none to toggle lists; ⌘⇧9 |
| Code block | ```` ``` ````; Tab indents selected lines |
| Divider | `---` |
| Bold, italic, underline, strike, code | ⌘B, ⌘I, ⌘U, ⌘⇧S or ⌘⇧X, ⌘E; `**`, `*` or `_`, `~~`, `` ` `` |
| Subscript, superscript | ⌘, and ⌘.; each takes the other off |
| Color | ⌘⇧H toggles a background; `setColor` and `setBackground` take a palette's name or a CSS color |
| Block actions | ⌘⇧↑ and ⌘⇧↓ (or ⌥⇧↑ and ⌥⇧↓) move the blocks the selection is in; ⌘D duplicates them |
| Alignment | ⌘⇧L, ⌘⇧E, ⌘⇧R, ⌘⇧J; opt-in with `defineTextAlign()` |
| Inactive selection | Selected text stays shaded while focus is in a popover or menu |
| Gap cursor | The arrows and a click reach the places between blocks that hold no text, such as before an image or table that starts the page or after one that ends it; typing there starts a paragraph. Drawn as `.ProseMirror-gapcursor`. A node spec's `allowGapCursor: false` keeps it out of that node |
| Click below | A click in the room below the last block puts the cursor in an empty text block at the end, adding one unless the last block is one; the room is the editor's own padding |
| Trailing node | Keeps a paragraph after a last block that isn't one, added in the same undo step as that block; opt-in with `defineTrailingNode()` |
| Link | ⌘K opens the link editor; a URL pasted over a selection links it; only http, https, mailto, tel and relative links are kept |

### Links

`linkAt(state)` returns `{ from, to, href }` for the link around the cursor or selection, or null. `updateLink(href)` points that whole link somewhere else, or links the selection when there is no link; `removeLink()` takes the whole link off. Each is one undo step. `openLinkEditor()`, bound to ⌘K, opens the link editor for a selection or a link, and `linkEditorOpen(state)` reports whether it is open; moving the selection closes it. `normalizeHref(text)` turns what someone typed into an href: it adds `https://` to bare domains and `mailto:` to email addresses, keeps relative links, and returns null for anything else, including `javascript:` links. `@editor-components/link-popover/react`'s `useLinkPopover()` builds a popover on these.

### Blocks

A block, to the block actions, is what a person sees as one: a list item rather than its first paragraph, and a quote rather than its only paragraph. `blockRange(state)` returns the blocks the selection is in, `{ from, to, parent, startIndex, endIndex }`, and `blockRangeAt(state, pos)` the block starting at `pos`. `moveBlock(-1 | 1)`, `duplicateBlock()` and `deleteBlock()` act on them and keep the selection with them, and `selectBlock(pos)` selects one as a node. Each is one undo step. `@editor-components/block-handle/react`'s `useBlockHandle()` builds a drag handle and block menu on these.

`turnInto(command, { into?, children? })` makes a block command work from any block, for a "Turn into" menu. A block whose text is a list item's or toggle heading's first line leaves it, with its children following it one level out and the items around it staying in their list; a block in a quote or callout leaves it alone. Then `command` makes it the new kind, all in one undo step. With `children`, a command that wraps (a list, a quote, a toggle heading) takes the children in too; `into` names the wrapper it makes, so a block already in one stays and the command can toggle it. `turnInto(setHeading({ level: 1 }))` makes a bulleted item a top-level heading, and `turnInto(toggleOrderedList(), { into: "ordered_list", children: true })` makes it a numbered item that keeps its nested items. A dry run, `command(state)`, says whether it can run, for a menu's enabled state.

### Toggles

A toggle list's items and toggle headings fold away the blocks under their first line. Whether a toggle is folded belongs to the reader, not the document: it is kept in the editor's state, so folding never edits the content. `toggleFold(pos)` and `isFolded(state, pos)` work on both. `setToggleHeading({ level })` makes the block at the cursor a toggle heading; a heading brings its section, the blocks up to the next heading of its level or higher. `unsetToggleHeading()` makes it a plain heading, followed by what was inside, and `isToggleHeading(state, level?)` reports whether the cursor is in one. Selecting text in a folded toggle unfolds it.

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

HTML from earlier versions, `<span data-text-color>` and `<mark data-color>`, reads as the same colors, and a pasted `<mark>` is a yellow background.

## License

MIT.

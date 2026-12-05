# @editor-components/extensions

Nodes, marks, keys and input rules for `@editor-components/core`, one extension per feature.

## Installation

```bash
npm i @editor-components/extensions @editor-components/core
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBold, defineDoc, defineHistory, defineLink, defineList, defineParagraph, defineText, toggleBold } from "@editor-components/extensions";

const extension = union(defineDoc(), defineText(), defineParagraph(), defineList(), defineBold(), defineLink(), defineHistory());

toggleBold()(view.state, view.dispatch);
```

`defineBasicExtension()` includes every extension in this package. Each extension is also its own entry point: `@editor-components/extensions/bold`, `/list`, `/trigger`. Commands are creators that return a ProseMirror `Command`: `toggleBold()`, `setHeading({ level: 2 })`. Tables are in [`@editor-components/table`](../table/README.md).

Node and mark names are ProseMirror's: `paragraph`, `heading`, `bullet_list`, `list_item`, `code_block`, `strong`, `em`. Lists, to-dos and toggle lists create `paragraph` and `list_item` nodes, so use them with `defineParagraph()` and `defineList()`.

| Extension | Shortcuts |
|---|---|
| Heading | `#`–`###` then space (up to `levels`, at most 6); ⌘⌥1–⌘⌥3 |
| Lists | `-`, `1.` then space; Tab and Shift+Tab nest |
| To-do | `[]` then space; ⌘Enter or a click on the box toggles, in an editable editor |
| Toggle list | `>` then space; ⌘Enter folds |
| Quote | `"` then space |
| Code block | ```` ``` ````; Tab indents selected lines |
| Divider | `---` |
| Bold, italic, underline, strike, code | ⌘B, ⌘I, ⌘U, ⌘⇧S or ⌘⇧X, ⌘E; `**`, `*` or `_`, `~~`, `` ` `` |
| Link | ⌘K opens the link editor; a URL pasted over a selection links it; only http, https, mailto, tel and relative links are kept |
| Trigger | Tracks a menu opened by a character such as `/` or `@` |

### Links

`linkAt(state)` returns `{ from, to, href }` for the link around the cursor or selection, or null. `updateLink(href)` points that whole link somewhere else, or links the selection when there is no link; `removeLink()` takes the whole link off. Each is one undo step. `openLinkEditor()`, bound to ⌘K, opens the link editor for a selection or a link, and `linkEditorOpen(state)` reports whether it is open; moving the selection closes it. `normalizeHref(text)` turns what someone typed into an href: it adds `https://` to bare domains and `mailto:` to email addresses, keeps relative links, and returns null for anything else, including `javascript:` links. `@editor-components/react`'s `useLinkPopover()` builds a popover on these.

## License

MIT.

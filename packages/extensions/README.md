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

`defineBasicExtension()` includes every extension. Each extension is also its own entry point: `@editor-components/extensions/bold`, `/list`, `/table`, `/trigger`. Commands are creators that return a ProseMirror `Command`: `toggleBold()`, `setHeading({ level: 2 })`, `insertTable()`.

Node and mark names are ProseMirror's: `paragraph`, `heading`, `bullet_list`, `list_item`, `code_block`, `strong`, `em`. Lists, to-dos and toggle lists create `paragraph` and `list_item` nodes, so use them with `defineParagraph()` and `defineList()`.

| Extension | Shortcuts |
|---|---|
| Heading | `#`–`######` then space |
| Lists | `-`, `1.` then space; Tab and Shift+Tab nest |
| To-do | `[]` then space; ⌘Enter toggles |
| Toggle list | `>` then space; ⌘Enter folds |
| Quote | `"` then space |
| Code block | ```` ``` ````; Tab indents selected lines |
| Divider | `---` |
| Bold, italic, underline, strike, code | ⌘B, ⌘I, ⌘U, ⌘⇧S, ⌘E; `**`, `*` or `_`, `~~`, `` ` `` |
| Link | A URL pasted over a selection links it; only http, https, mailto, tel and relative links are kept |
| Table | Tab and Shift+Tab move between cells; Tab in the last cell adds a row |
| Trigger | Tracks a menu opened by a character such as `/` or `@` |

## License

MIT.

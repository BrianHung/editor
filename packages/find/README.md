# @editor-components/find

Find and replace for `@editor-components/core`, on [prosemirror-search](https://github.com/ProseMirror/prosemirror-search). Matches are marked in the text as you type, with options for matching case, whole words and regular expressions, and a replacement can be applied to one match or to all of them at once.

## Installation

```bash
npm install @editor-components/find prosemirror-search
```

The `/react` entry also needs `@base-ui/react`, a peer, so an app that already uses Base UI keeps one copy.

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineFind } from "@editor-components/find";
import { Find, useFind } from "@editor-components/find/react";
import { Editor } from "@editor-components/react";

const extension = union(defineBasicExtension(), defineFind());

function FindBar() {
  const find = useFind();
  if (!find.open) return null;
  return (
    <Find.Root value={find}>
      <Find.Input />
      <Find.Toggle option="caseSensitive">Aa</Find.Toggle>
      <Find.Count />
      <Find.Previous>Previous</Find.Previous>
      <Find.Next>Next</Find.Next>
      <Find.ReplaceInput />
      <Find.Replace>Replace</Find.Replace>
      <Find.ReplaceAll>Replace All</Find.ReplaceAll>
      <Find.Close>Done</Find.Close>
    </Find.Root>
  );
}

function Page() {
  return (
    <Editor.Root extension={extension}>
      <Editor.Content />
      <FindBar />
    </Editor.Root>
  );
}
```

Show the bar while `find.open` is true, in a popover or anywhere else. Its field takes focus when find opens.

## Keys

| Keys | Where | Action |
|---|---|---|
| ⌘F | Text or find bar | Opens find and selects the find field. Selected text becomes the query. |
| Return, ⇧Return | Find field | Goes to the next or previous match. |
| ⌘G, ⇧⌘G | Text or find bar | Goes to the next or previous match. |
| Return, ⌘Return | Replace field | Replaces the current match, or every match. |
| F6 | Text or open find bar | Moves focus to the find field, or from the bar back to the text, as between a page's landmarks. |
| Escape | Text or find bar | Closes find, leaving the current match selected, and returns focus to the text. |

The current match is the selection: next and previous select a match, wrapping around, and it scrolls into view.

## Matches

prosemirror-search marks each match with the class `ProseMirror-search-match`, and the selected one with `ProseMirror-active-search-match` instead. Style them by those classes:

```css
.ProseMirror-search-match { background: color-mix(in oklab, Highlight 25%, transparent); }
.ProseMirror-active-search-match { background: color-mix(in oklab, Highlight 40%, transparent); }
```

Matches stay within a block.

## State and commands

`findOf(state)` returns `{ open, query, replacement, options, matches, current, error }`. `matches` lists `{ from, to }` positions in document order, `current` is the index of the selected match (-1 when the selection isn't one), and `error` describes a regular expression that doesn't compile.

- `openFind` opens find on the selected text, or else the last query, selects the first match from the selection on, and asks for the find field. `openFindWith(query)` opens it on `query`.
- `setFindQuery(query, options?)` looks for `query`, with `{ caseSensitive, wholeWord, regex }` changed as given.
- `findNext` and `findPrev`, prosemirror-search's own commands, select the next and previous match.
- `setFindReplacement(text)` sets what a match is replaced with.
- `replaceMatch` replaces the selected match with it and selects the next.
- `replaceAllMatches` replaces every match in one change, which a single undo reverts.
- `closeFind` closes find.

A replacement can refer to the match with `$&`, to groups of a regular expression with `$1`, and to a dollar sign with `$$`.

## React

`useFind()` returns the find state with actions: `setQuery`, `setOption`, `setReplacement`, `next`, `previous`, `replace`, `replaceAll`, `show` (open find and focus its field), and `close({ focus })`, which by default gives the text its focus back. `total` is how many matches there are, and `canReplace` whether there is one to replace and the mode can edit (Replace and Replace all are off otherwise). `anchor` positions a popover against the editor, and `inputRef` is the field `show` focuses: `Find.Input` attaches it, and so can a field of your own.

The `Find` parts are built on Base UI (`useRender`, and `Toggle` for the options) and render no classes. The count is announced through a polite live region in `Find.Root`. Style them by `data-slot` and their state attributes.

| Part | Element | State |
|---|---|---|
| `Find.Root` | `role="search"` landmark; announces the count | `data-open`, `data-empty`, `data-invalid` |
| `Find.Input` | Search field | `data-invalid` |
| `Find.ReplaceInput` | Text field | |
| `Find.Count` | "3 of 12", or "No results" | `data-empty` |
| `Find.Next`, `Find.Previous` | Buttons | `data-disabled` |
| `Find.Replace`, `Find.ReplaceAll` | Buttons | `data-disabled` |
| `Find.Toggle` | Toggle button for `option`, with `aria-pressed` | `data-option`, `data-selected` |
| `Find.Close` | Button | |

The parts' words are in English. For others, wrap the bar in `<FindLabels.Provider value={{ find: "Rechercher" }}>`; `count(current, total)` sets how the count reads and is announced.

## License

MIT.

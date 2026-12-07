# @editor-components/find

Find and replace for `@editor-components/core`. Matches are marked in the text as you type, with options for matching case, whole words and regular expressions, and a replacement can be applied to one match or to all of them at once.

## Installation

```bash
npm i @editor-components/find
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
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
| Escape | Text or find bar | Closes find, selects the current match, and returns focus to the text. |

Next and previous wrap around, and the current match scrolls into view.

## Matches

Each match is a `<span data-find-match>` decoration, and the current one also has `data-find-current`. Style them by those attributes:

```css
[data-find-match] { background: color-mix(in oklab, Highlight 25%, transparent); }
[data-find-current] { outline: 2px solid Highlight; }
```

Matches stay within a block. After an edit, only the blocks that changed are searched again; the other matches move with the text.

## State and commands

`findState(state)` returns `{ open, query, options, matches, current, error }`. `matches` lists `{ from, to }` positions in document order, `current` is an index into it (-1 when there are none), and `error` describes a regular expression that doesn't compile.

- `openFind(query?)` opens find and asks for the find field.
- `setFindQuery(query, options?)` looks for `query`, with `{ caseSensitive, wholeWord, regex }` changed as given.
- `findNext()` and `findPrevious()` move the current match.
- `replaceCurrent(text)` replaces the current match and moves to the next.
- `replaceAll(text)` replaces every match in one change, which a single undo reverts.
- `closeFind({ select })` closes find, selecting the current match unless `select` is false.

In regular expression mode, a replacement can refer to the match with `$&`, to groups with `$1` or `$<name>`, and to a dollar sign with `$$`.

## React

`useFind()` returns the find state with actions: `setQuery`, `setOption`, `next`, `previous`, `replace`, `replaceAll`, `show` (open find and focus its field), and `close({ select, focus })`, which by default selects the current match and gives the text its focus back. `anchor` positions a popover against the editor, and `inputRef` is the field `show` focuses: `Find.Input` attaches it, and so can a field of your own.

The `Find` parts are built on React Aria and render no classes. Style them by `data-slot` and their state attributes.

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

The parts' words are in English. For others, wrap the bar in `<FindLabels.Provider value={{ ...defaultFindLabels, find: "Rechercher" }}>`; `count(current, total)` sets how the count reads and is announced.

## License

MIT.

# @editor-components/find

Find and replace for `@editor-components/core`, built on [prosemirror-search](https://github.com/ProseMirror/prosemirror-search). Matches are marked as you type. Options match case, whole words or a regular expression. A replacement applies to one match or to all.

## Installation

```bash
npm install @editor-components/find prosemirror-search
```

The `/react` entry also needs `@base-ui/react`, as a peer dependency.

## Usage

```tsx
import { basicSetup } from "@editor-components/basic";
import { find } from "@editor-components/find";
import { Find, useFind } from "@editor-components/find/react";
import { Editor } from "@editor-components/react";

const extension = [basicSetup(), find()];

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
    <Editor.Root extensions={extension}>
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

The current match is the selection. Next and previous select a match, wrap around, and scroll it into view.

## Matches

Each match is a decoration named `search-match`, with `data-search-match`. The selected one is `search-match-active` instead, with `data-search-match="active"`. Give them their look with `decorationAttributes`:

```ts
import { decorationAttributes } from "@editor-components/core";

const matches = decorationAttributes.of({
  "search-match": { class: "bg-yellow-100" },
  "search-match-active": { class: "bg-yellow-300" },
});
```

A find bar over the text calls `find.cover(view, element)` while it is open, so a match brought into view lands below it. `Find.Root` does this for its own element.

Matches stay within a block.

## State and commands

`findOf(state)` returns `{ open, query, replacement, options, matches, current, error }`. `matches` lists `{ from, to }` positions in document order. `current` is the selected match's index, or -1 when the selection isn't a match. `error` describes a regular expression that doesn't compile.

- `find.open` opens find on the selected text, or else the last query. It selects the first match after the selection and focuses the find field. `find.openWith(query)` opens it on `query`.
- `find.setQuery(query, options?)` looks for `query`, changing `{ caseSensitive, wholeWord, regexp }` as given.
- `findNext` and `findPrev`, from prosemirror-search, select the next and previous match.
- `find.setReplacement(text)` sets what a match is replaced with.
- `find.replace` replaces the selected match and selects the next.
- `find.replaceAll` replaces every match in one undo step.
- `find.close` closes find.

In a replacement, `$&` is the match, `$1` a regular expression's group, and `$$` a dollar sign.

## React

`useFind()` returns the find state with these actions: `setQuery`, `setOption`, `setReplacement`, `next`, `previous`, `replace`, `replaceAll`, `show` (open and focus the field) and `close({ focus })`. `total` is the number of matches. `replaceable` is true when there is a match and the mode allows editing. `anchor` positions a popover. `inputRef` is the field `show` focuses; `Find.Input` attaches it.

The `Find` parts are built on Base UI (`useRender`, and `Toggle` for the options) and render no classes. `Find.Root` announces the count in a polite live region. Style the parts by `data-slot` and their state attributes.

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

The parts' text is phrases, translated with core's `phrases` facet: `phrases.of({ Find: "Rechercher", "$1 of $2": "$1 sur $2" })`. The count reads `"$1 of $2"` or `"No results"`.

## License

MIT.

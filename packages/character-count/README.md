# @editor-components/character-count

Characters and words for `@editor-components/core`, for the whole document or the selection, and an optional limit on how many characters it takes.

## Installation

```bash
npm i @editor-components/character-count
```

## Counting

```ts
import { countSelection, countText } from "@editor-components/character-count";

countText(state.doc); // { characters: 42, words: 8 }
countSelection(state); // the same, for what is selected
```

Counting is a pure function of the document and needs no extension. A whole document's count is kept until the document changes.

- Characters are counted as people see them: an emoji or an accented letter is one.
- Words follow the language's own word breaks, so text without spaces between words counts too.
- A node that reads as text counts as it reads (its `leafText`): a mention as its label, `@Ada`; an equation as its source. A line break is one character. Other leaves, such as an image or a divider, count as nothing.
- Blocks add no characters between them, but do separate words.

## A limit

```ts
import { defineCharacterCount } from "@editor-components/character-count";

const extension = union(defineBasicExtension(), defineCharacterCount({ limit: 280 }));
```

A change that would take the document past the limit doesn't happen: typing stops at it, and a paste that would go past it is turned down. A change that makes a document already over the limit shorter goes through, so a long document that was loaded can still be edited down. Changes not made by the person typing, such as a collaborator's (`addToHistory: false`), aren't refused.

## React

```tsx
import { useCharacterCount } from "@editor-components/character-count/react";

function Count() {
  const { characters, words, selection, remaining } = useCharacterCount();
  return <span>{selection ? `${selection.words} of ${words} words` : `${characters} characters`}</span>;
}
```

`useCharacterCount()` reads the nearest `<Editor.Root>`. It gives `characters` and `words`, `selection` (null when nothing is selected), and `limit` and `remaining` (null without a limit). The component re-renders only when a count changes.

## License

MIT.

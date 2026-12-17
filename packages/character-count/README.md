# @editor-components/character-count

Characters and words for `@editor-components/core`, for the whole document or the selection, and optional limits on how many it takes.

## Installation

```bash
npm install @editor-components/character-count
```

## Counting

```ts
import { selectionCountOf, characterCount } from "@editor-components/character-count";

characterCount.countText(state.doc); // { characters: 42, words: 8 }
selectionCountOf(state); // the same, for what is selected
characterCount.countText(state.doc, { from, to }); // the same, for a range
```

Counting is a pure function of the document and needs no extension. A whole document's count is kept until the document changes.

- Characters are counted as people see them: an emoji or an accented letter is one.
- Words follow the language's own word breaks, so text without spaces between words counts too.
- A node that reads as text counts as it reads (its `leafText`): a mention as its label, `@Ada`; an equation as its source. A line break is one character. Other leaves, such as an image or a divider, count as nothing.
- Blocks add no characters between them, but do separate words.

## Limits

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { characterCount } from "@editor-components/character-count";

const extension = union(basicSetup(), characterCount({ maxCharacters: 280 }));
```

`maxCharacters` caps the characters and `maxWords` the words; give either or both. Given more than once, the lowest of each holds.

A change that would take the document past a limit doesn't happen: typing stops at it, and a paste that would go past it is turned down whole. Some changes go through all the same:

- A change that adds nothing to a count already over its limit, so a document loaded that way can be edited down.
- Another peer's change (`isRemoteTransaction` in `@editor-components/core/binding`). Refusing it would leave this copy of the document different from the others.
- Text being composed with an input method, as Chinese, Japanese and Korean are typed. Refusing it would break the composition. A composition that ends past the limit stays, and the next change can only shorten the text.

`characterCountOf(state)` returns the counts of the document and the selection, and the limits: `{ characters, words, selection, maxCharacters, maxWords }`, with `selection` null when nothing is selected and a limit null when there is none.

## React

```tsx
import { useCharacterCount } from "@editor-components/character-count/react";

function Count() {
  const { characters, words, selection, maxCharacters } = useCharacterCount();
  return <span>{selection ? `${selection.words} of ${words} words` : `${characters} of ${maxCharacters} characters`}</span>;
}
```

`useCharacterCount()` returns `characterCountOf` for the nearest `<Editor.Root>`. The component re-renders only when a count or a limit changes.

## License

MIT.

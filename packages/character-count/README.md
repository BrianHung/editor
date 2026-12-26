# @editor-components/character-count

Counts the characters and words in a document or selection, and optionally limits them.

## Installation

```bash
npm install @editor-components/character-count
```

## Counting

```ts
import { characterCount } from "@editor-components/character-count";

characterCount.countText(state.doc); // { characters: 42, words: 8 }
characterCount.selectionOf(state); // the same, for what is selected
characterCount.countText(state.doc, { from, to }); // the same, for a range
```

Counting needs no extension. A document's count is cached until the document changes.

- Characters are counted as people see them: an emoji or an accented letter is one.
- Words follow the language's word breaks, so languages without spaces count correctly.
- A node with text counts as its `leafText`: a mention as its label, `@Ada`; an equation as its source. A line break is one character. Other leaves, such as images and dividers, count as nothing.
- Blocks add no characters, but separate words.

## Limits

```ts
import { basicSetup } from "@editor-components/basic";
import { characterCount } from "@editor-components/character-count";

const extension = [basicSetup(), characterCount({ maxCharacters: 280 })];
```

`maxCharacters` caps characters and `maxWords` caps words. Give either or both. When a limit is given more than once, the lowest applies.

A change that would pass a limit is refused: typing stops, and a paste that would go past it is refused whole. These changes still apply:

- A change that doesn't raise a count already over its limit, so an oversized document can be edited down.
- Another peer's change (`isRemoteTransaction` in `@editor-components/core/binding`). Refusing it would make the copies differ.
- Input method composition, used to type Chinese, Japanese and Korean. A composition that ends past the limit stays, and the next change can only shorten the text.

`characterCountOf(state)` returns `{ characters, words, selection, maxCharacters, maxWords }`. `selection` is null when nothing is selected, and a limit is null when unset.

## React

```tsx
import { characterCountOf } from "@editor-components/character-count";
import { useEditorState } from "@editor-components/react";

function Count() {
  const { characters, words, selection, maxCharacters } = useEditorState(characterCountOf);
  return <span>{selection ? `${selection.words} of ${words} words` : `${characters} of ${maxCharacters} characters`}</span>;
}
```

`characterCountOf` is a reader with its own equality, so `useEditorState(characterCountOf)` re-renders only when a count or limit changes.

## License

MIT.

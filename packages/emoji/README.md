# @editor-components/emoji

Emoji for `@editor-components/core`. Type `:smile:` and it becomes 😄; type `:smi` and a menu offers matching emoji; open a picker to browse them all. Emoji go into the document as plain Unicode text, so the content stays portable: it reads the same in HTML, Markdown, plain text, and any other editor.

The data, search, and picker come from [emoji-components](https://emoji.brianhung.me).

## Installation

```bash
npm i @editor-components/emoji
```

For the React menu and picker, also install `emoji-components`.

```bash
npm i emoji-components
```

## Usage

```tsx
import { Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { defineEmoji } from "@editor-components/emoji";
import { EmojiPicker, useEmojiMenu } from "@editor-components/emoji/react";

const extension = union(
  defineBasicExtension(),
  withPriority(defineTrigger({ chars: { ":": "emoji" } }), Priority.high),
  defineEmoji(),
);

function EmojiMenu() {
  const menu = useEmojiMenu();
  // Put menu.items in a popover anchored to menu.anchor, as with any suggestion menu.
}

function Picker() {
  return (
    <EmojiPicker.Root>
      <EmojiPicker.Search>
        <EmojiPicker.SearchInput />
      </EmojiPicker.Search>
      <EmojiPicker.CategoryNav />
      <EmojiPicker.Viewport style={{ height: 320 }} />
    </EmojiPicker.Root>
  );
}
```

Render `EmojiMenu` and `Picker` inside `Editor.Root`.

| Input | Result |
|---|---|
| `:smile:` | 😄, when the closing colon is typed |
| `:smi` | The `:` menu, with emoji whose shortcodes or keywords match |
| `:)` | Text; the menu closes, so Enter reaches the editor |
| Backspace right after a conversion | The shortcode again |

Shortcodes convert at the start of a block or after a space or an opening bracket, so times such as `10:30:` stay as text. Unknown shortcodes stay as text, as does anything in code.

## Emoji data

`defineEmoji` reads an emoji store from `@emoji-components/core`. In React, leave it out: the menu and the picker supply emoji-components' store (an `EmojiProvider`'s, or its shared one) to the editor, so the shortcode rule, the menu, and the picker share one skin tone and one list of frequently used emoji. By default the store fetches the English dataset from jsDelivr the first time it is needed.

Without React, create a store and pass it in.

```ts
import { createEmojiStore, defineEmoji } from "@editor-components/emoji";

const store = createEmojiStore({ locale: "fr" });
const extension = union(defineBasicExtension(), defineEmoji({ store }));
```

Until the data has loaded, shortcodes stay as text and searches return nothing.

## Core

- `defineEmoji({ store?, trigger? })` adds the `:shortcode:` input rule and holds the editor's store. `trigger` names the `:` menu in `defineTrigger`, which an emoticon closes. It defaults to `"emoji"`.
- `insertEmoji(emoji, range?)` inserts an emoji as text and closes the trigger menu. It replaces `range` if given, otherwise the open trigger and its query, otherwise the selection. The emoji takes the marks of the text around it.
- `searchEmoji(store, query, { limit? })` returns up to `limit` (8 by default) `EmojiMatch` objects, best first: shortcodes the query starts, ranked by relevance and by how often each has been picked, then emoji whose names or keywords match. Each match has `emoji` (in the store's skin tone), `unified`, `name`, and the `shortcode` that matched.
- `getEmojiStore(state)` and `supplyEmojiStore(state, store)` read and supply the editor's store.
- `emojiShortcodeRule(getStore)` is the input rule on its own, for an editor not built with `@editor-components/core`.

## React

### `useEmojiMenu(options?)`

The `:` menu, built on `useSuggestionMenu` from `@editor-components/react`, and returning the same value. Picking an emoji counts it as used and inserts it.

- `kind`: the trigger's name. Defaults to `"emoji"`.
- `limit`: how many emoji to offer. Defaults to 8.
- `minQuery`: how many characters to wait for after the colon. Defaults to 2, so `:D` stays text.
- `onSelect(match, view)`: replaces the default insertion.

### `EmojiPicker`

The parts of emoji-components' picker: a search field, category navigation, a virtualized emoji grid with two-dimensional arrow-key navigation, a skin tone menu, and a preview. `EmojiPicker.Root` inserts what is picked at the editor's selection and returns focus to the text.

- `recents`: a "Frequently used" section first. `true` shows 16, a number shows that many, and `false` leaves the section out. Defaults to `true`. emoji-components keeps the list in `localStorage`; to keep it elsewhere, wrap the editor in its `EmojiProvider` with `frequents` and `onFrequentsChange`.
- `onSelect(selection, view)`: replaces the default insertion.

The parts are unstyled. See the [emoji-components docs](https://emoji.brianhung.me) for each part's data attributes and CSS variables.

### `useEditorEmojiStore()`

The store the editor uses, which re-renders the component when its data loads.

`EmojiProvider`, `Emoji`, and `emojiPickerInitialFocus` are re-exported from emoji-components.

## License

MIT.

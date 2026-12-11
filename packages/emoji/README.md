# @editor-components/emoji

Emoji for `@editor-components/core`. Type `:smile:` and it becomes 😄; type `:smi` and a menu offers matching emoji; open a picker to browse them all. Emoji go into the document as plain Unicode text, so the content stays portable: it reads the same in HTML, Markdown, plain text, and any other editor.

The data, search, and picker come from [emoji-components](https://emoji.brianhung.me).

## Installation

```bash
npm i -E @editor-components/emoji@alpha
```

The data comes from `@emoji-components/core`. For the `:` menu, also install `@editor-components/autocomplete`; for the React picker, `emoji-components`. The emoji-components packages are prereleases, pinned to `1.0.0-alpha.4`.

```bash
npm i @emoji-components/core@1.0.0-alpha.4 @editor-components/autocomplete emoji-components@1.0.0-alpha.4
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { useAutocomplete } from "@editor-components/autocomplete/react";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineEmoji } from "@editor-components/emoji";
import { EmojiPicker, useEmojiCompletions } from "@editor-components/emoji/react";

const extension = union(defineBasicExtension(), defineEmoji());

function EmojiMenu() {
  useEmojiCompletions();
  const list = useAutocomplete();
  // Put list's options in a popover anchored to its anchor, as with any autocomplete menu.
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

Without React, create a store with `@emoji-components/core` and pass it in.

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineEmoji } from "@editor-components/emoji";
import { createEmojiStore } from "@emoji-components/core";

const store = createEmojiStore({ locale: "fr" });
const extension = union(defineBasicExtension(), defineEmoji({ store }));
```

Until the data has loaded, shortcodes stay as text and searches return nothing.

## Core

- `defineEmoji({ store?, lazy? })` adds the `:shortcode:` input rule and holds the editor's store, loading its data once the editor is on the page. With `lazy`, the data loads when a `:` query first asks for it (`:sm`), for an editor on every screen, such as a message composer, that mostly goes without emoji; a `:shortcode:` typed before it is in stays as text.
- `emojiCompletions({ limit?, minQuery?, matchBy? })` is the `:` completion source for `@editor-components/autocomplete`: the emoji `searchEmoji` finds for the query, best first. Picking one counts it as used and inserts it. An emoticon such as `:)` offers nothing, so the keys after it reach the editor. `limit` defaults to 8; `minQuery`, the characters to wait for after the colon, defaults to 2, so `:D` stays text; `matchBy` is as for `searchEmoji`, and a search engine that answers later is waited for.
- `insertEmoji(emoji, range?)` inserts an emoji as text. It replaces `range` if given, otherwise the selection. The emoji takes the marks of the text around it.
- `searchEmoji(store, query, { limit?, matchBy? })` returns up to `limit` (8 by default) `EmojiMatch` objects, best first, matched as emoji-components' suggestions match. By `"shortcode"` (the default), the shortcodes the query starts, ranked by relevance and by how often each has been picked, then emoji whose names or keywords match. By `"search"`, emoji whose names and keywords match, from the store's search engine, each shown by its first shortcode: `:party` finds 🎉 first, as Notion's and Slack's emoji menus do. A search engine that answers later (a custom `search` returning a promise) gives nothing here. Each match has `emoji` (in the store's skin tone), `unified`, `name`, the `shortcode` that matched, `match`, where in the shortcode the query is (`[0, 3]` for `smi` in `smile`; null for a name or keyword), and the store's `record`.
- `emojiStoreOf(state)` reads the editor's store, and the command `supplyEmojiStore(store)` gives one to an editor whose `defineEmoji` had none.
- `configureEmojiCompletions({ limit?, minQuery?, matchBy? })` sets how the `:` list offers emoji while the editor runs, over the options `emojiCompletions` was made with: each option given wins, and one left out is the source's own again. A look that offers 25 by shortcode in one app and 200 by name in another sets it, without a new editor. Not an edit.

## React

### `useEmojiCompletions(options?)`

The `:` list, ready from the first `:xx`, with no code of yours: as the component mounts, it supplies emoji-components' store to the editor (the one the picker uses), so the list can open even with `defineEmoji({ lazy: true })`, whose data then loads on that first query; and `options` (`limit`, `minQuery`, `matchBy`) say how the list offers emoji (`configureEmojiCompletions`), again whenever they change, so a look can change them live. Under `Editor.Root` it adds `emojiCompletions()` to the editor's autocomplete while mounted. Under `Editor.Provider`, whose plugins are the view's owner's, put `defineAutocomplete({ sources: [emojiCompletions()] })` in the view's state and call the hook all the same: it adds no second source, and supplies and configures that one. Mount it where it stays mounted (beside the box, not in a menu drawn only while the list is open). Read the open list with `useAutocomplete()` from `@editor-components/autocomplete/react`, or `useEmojiMenu()`.

```tsx
// A view you own: the source in its state, the store and the look's options from the hook.
const state = createState(union(defineMessage(), defineEmoji({ lazy: true }), defineAutocomplete({ sources: [emojiCompletions()] })));

function EmojiCompletions({ look }: { look: "list" | "grid" }) {
  useEmojiCompletions(look === "grid" ? { limit: 200, matchBy: "search" } : { limit: 25 });
  return null;
}
```

### `useEmojiMenu({ ownKeys? })`

The open `:` list in the shape emoji-components' suggestion menus take (`UseEmojiMenu`, emoji-components' `UseEmojiSuggestionsReturnValue`: `open`, `query`, `suggestions` of `{ record, shortcode, match }`, `highlightedIndex`, `highlight`, `pick`, `insert`, `dismiss`, `anchor`, and the prop getters), so its styled menus draw the editor's completions. Highlighting, picking and dismissing go to the autocomplete; its keys stay with the editor, and `onKeyDown` takes none. Call `useEmojiCompletions()` beside it, where it stays mounted. For a view you own, render the menu under `Editor.Provider` and put `defineEmoji()` and `defineAutocomplete({ sources: [emojiCompletions()] })` in the view's state:

```tsx
function ComposerEmojiMenu() {
  const menu = useEmojiMenu();
  return <EmojiSuggestions {...menu} />;
}

<Editor.Provider view={view} state={state}>
  <EmojiCompletions look="list" />
  <ComposerEmojiMenu />
</Editor.Provider>;
```

A menu that navigates itself, such as emoji-components' picker grid with `keyboardTarget`, passes `ownKeys: true`: the autocomplete leaves it the arrows, Enter and Tab (see `setCompletionList` in `@editor-components/autocomplete`), keeps Escape, and the grid picks with `insert`. For a Notion-style grid that finds emoji by name, give the view `emojiCompletions({ matchBy: "search", limit: 200 })`:

```tsx
function ComposerEmojiGrid() {
  const view = useEditorView();
  const menu = useEmojiMenu({ ownKeys: true });
  if (!view || !menu.open) return null;
  return (
    <EmojiPicker.Root query={menu.query} keyboardTarget={view.dom} columns={12} searchResults="grouped" searchLimit={200} onSelect={(selection) => menu.insert(selection)}>
      <EmojiPicker.Viewport />
    </EmojiPicker.Root>
  );
}
```

### `EmojiPicker`

The parts of emoji-components' picker: a search field, category navigation, a virtualized emoji grid with two-dimensional arrow-key navigation, a skin tone menu, and a preview. `EmojiPicker.Root` inserts what is picked at the editor's selection and returns focus to the text.

- `frequent`: a "Frequently used" section first: how many it shows (16 by default), or `false` to leave it out. emoji-components keeps the list in `localStorage`; to keep it elsewhere, wrap the editor in its `EmojiProvider` with `frequents` and `onFrequentsChange`.
- `onSelect(selection, view)`: replaces the default insertion.

The parts are unstyled. See the [emoji-components docs](https://emoji.brianhung.me) for each part's data attributes and CSS variables.

### `useEditorEmojiStore()`

The store the editor uses, which re-renders the component when its data loads. It supplies emoji-components' store to the editor as it mounts; `useEmojiCompletions`, `useEmojiMenu` and `EmojiPicker` call it.

`EmojiProvider`, `Emoji` and `emojiPickerInitialFocus` come from `emoji-components` itself.

## License

MIT.

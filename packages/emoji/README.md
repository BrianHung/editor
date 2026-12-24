# @editor-components/emoji

Emoji for `@editor-components/core`. `:smile:` becomes 😄, `:smi` opens a menu of matching emoji, and a picker browses them all. Emoji are plain Unicode text, so they read the same in HTML, Markdown and any other editor.

The data, search, and picker come from [emoji-components](https://emoji.brianhung.me).

## Installation

```bash
npm install @editor-components/emoji
```

The data comes from `@emoji-components/core`. The `:` menu also needs `@editor-components/autocomplete`, and the React picker `emoji-components`:

```bash
npm install @emoji-components/core@1.0.0-alpha.4 @editor-components/autocomplete emoji-components@1.0.0-alpha.4
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { useAutocomplete } from "@editor-components/autocomplete/react";
import { basicSetup } from "@editor-components/basic";
import { emoji } from "@editor-components/emoji";
import { EmojiPicker, useEmojiCompletions } from "@editor-components/emoji/react";

const extension = union(basicSetup(), emoji());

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

Shortcodes convert at the start of a block, or after a space or an opening bracket, so `10:30:` stays as text. Unknown shortcodes and anything in code stay as text.

## Emoji data

`emoji` reads an emoji store from `@emoji-components/core`. In React, leave it out: the menu and picker supply emoji-components' store, so all three share one skin tone and one list of frequently used emoji. By default the store fetches the English dataset from jsDelivr when first needed.

Without React, create a store with `@emoji-components/core` and pass it in.

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { emoji } from "@editor-components/emoji";
import { createEmojiStore } from "@emoji-components/core";

const store = createEmojiStore({ locale: "fr" });
const extension = union(basicSetup(), emoji({ store }));
```

Until the data has loaded, shortcodes stay as text and searches return nothing.

## Core

- `emoji({ store?, lazy? })` adds the `:shortcode:` input rule and holds the editor's store. Its data loads once the editor is on the page. With `lazy`, it loads on the first `:` query instead, for an editor that rarely needs emoji, such as a message box. A `:shortcode:` typed before the data loads stays as text.
- `emojiCompletions({ limit?, minQuery?, matchBy?, rank?, keywords? })` adds the `:` completions to `@editor-components/autocomplete` and turns it on. Picking an emoji counts it as used and inserts it. An emoticon such as `:)` offers nothing, so the next keys reach the editor.
  - `limit` defaults to 8.
  - `minQuery`, the characters after the colon to wait for, defaults to 2, so `:D` stays text.
  - `matchBy`: `"shortcode"` (the default) matches shortcodes that start with the query, ranked by relevance and use, then names and keywords. `"search"` uses the store's search engine on names and keywords, and shows each emoji's first shortcode (`:party` finds 🎉 first).
  - `rank` orders equal matches. `"common"` (the default) uses the search engine's order. `"shortest"` puts the shortest shortcode first, then alphabetical (`:smi`: smile, smirk, smiley). A list of shortcodes puts those first, in order.
  - `keywords` maps a shortcode to more words that find it (`{ wink: ["smile"] }`).
- `emoji.insert(emoji, range?)` inserts an emoji as text, replacing `range` or the selection. It takes the marks of the text around it.
- Without React, the store and options are what `emoji` and `emojiCompletions` were given. To change them while the editor runs, put those extensions in a compartment and reconfigure it.

## React

### `useEmojiCompletions(options?)`

Turns on the `:` list. On mount it supplies emoji-components' store to the editor, so the list opens even with `emoji({ lazy: true })`. `options` (`limit`, `minQuery`, `matchBy`, `rank`, `keywords`) override `emojiCompletions`' options, and update live when they change.

Under `Editor.Root`, it adds the `:` completions while mounted. Inside your own `<ProseMirror>`, put `emojiCompletions()` in its state and still call the hook; it sets the store and options there without adding a second source. Mount it where it stays mounted, beside the box rather than inside the menu. Read the open list with `useAutocomplete()` from `@editor-components/autocomplete/react`, or `useEmojiMenu()`.

```tsx fragment
// A view you own: the source in its state, the store and the look's options from the hook.
const state = createState(union(message(), emoji({ lazy: true }), emojiCompletions(), ownedView()));

function EmojiCompletions({ look }: { look: "list" | "grid" }) {
  useEmojiCompletions(look === "grid" ? { limit: 200, matchBy: "search" } : { limit: 25 });
  return null;
}
```

### `useEmojiMenu({ ownKeys? })`

Returns the open `:` list in the shape emoji-components' suggestion menus take. `EmojiSuggestionsValue` matches emoji-components' `UseEmojiSuggestionsReturnValue`: `open`, `query`, `suggestions` of `{ record, shortcode, match }`, `highlightedIndex`, `highlight`, `pick`, `insert`, `dismiss`, `anchor` (an `VirtualAnchor` at the `:`), and prop getters that merge your props. Highlighting, picking and dismissing go to the autocomplete; keys stay with the editor. Call `useEmojiCompletions()` beside it. Inside your own `<ProseMirror>`, render the menu inside it with `emoji()` and `emojiCompletions()` in its state:

```tsx fragment
function ComposerEmojiMenu() {
  const menu = useEmojiMenu();
  return <EmojiSuggestions {...menu} />;
}

<ProseMirror state={state} dispatchTransaction={useEditorDispatch(setState)} {...viewComponentsOf(state)}>
  <ProseMirrorDoc />
  <EmojiCompletions look="list" />
  <ComposerEmojiMenu />
</ProseMirror>;
```

A menu that handles its own keys, such as emoji-components' picker grid with `keyboardTarget`, passes `ownKeys: true`. The autocomplete then leaves it the arrows, Enter and Tab, and keeps Escape (see `autocompletion.setList`). The grid picks with `insert`. For a grid that finds emoji by name, give the view `emojiCompletions({ matchBy: "search", limit: 200 })`:

```tsx fragment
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

The parts of emoji-components' picker: a search field, category navigation, a virtualized grid with arrow-key navigation, a skin tone menu and a preview. `EmojiPicker.Root` inserts the pick at the selection and returns focus to the text.

- `frequent`: how many emoji the "Frequently used" section shows (16 by default), or `false` for none. The list lives in `localStorage`. To store it elsewhere, wrap the editor in `EmojiProvider` with `frequents` and `onFrequentsChange`.
- `onSelect(selection, view)`: replaces the default insertion.

The parts are unstyled. See the [emoji-components docs](https://emoji.brianhung.me) for each part's data attributes and CSS variables.

`useEmojiCompletions`, `useEmojiMenu` and `EmojiPicker` each supply emoji-components' store on mount, unless `emoji` was given one.

`EmojiProvider`, `Emoji` and `emojiPickerInitialFocus` come from `emoji-components` itself.

## License

MIT.

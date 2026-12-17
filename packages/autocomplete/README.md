# @editor-components/autocomplete

Completions for ProseMirror from sources that answer now or later: a `/` menu of blocks, people found on a server after `@`, emoji after `:`. Its model follows [`@codemirror/autocomplete`](https://codemirror.net/docs/ref/#autocomplete): a source takes a context and returns a result, a promise of one, or null.

## Installation

```bash
npm install @editor-components/autocomplete
```

## Usage

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { type CompletionSource, autocompletion } from "@editor-components/autocomplete";

const blocks: CompletionSource = (ctx) => {
  const t = ctx.trigger("/");
  if (!t) return null;
  return { from: t.from, queryFrom: t.queryFrom, options: BLOCKS, validFor: /^\w*$/, placeholder: "Type to search" };
};

const people: CompletionSource = async (ctx) => {
  const t = ctx.trigger("@", { spaced: true });
  if (!t) return null;
  const found = await fetch(`/people?q=${encodeURIComponent(t.query)}`, { signal: ctx.signal }).then((r) => r.json());
  return { from: t.from, queryFrom: t.queryFrom, options: found, filter: false };
};

const extension = union(basicSetup(), autocompletion({ sources: [blocks, people] }));
```

Return null synchronously where a source has nothing to offer, as `people` does before `@`; an answer that is a promise shows the list as pending until it comes.

Sources are a facet, so any extension can add one: `completionSource.of(people)` adds a source and turns autocomplete on, which lets a menu bring its own source with `useExtension`. `autocompletion({ sources, activateOnTyping, closeOnBlur, submenuKeys, announce })` adds sources and sets the options.

## Sources and results

| Field | |
|---|---|
| `from`, `queryFrom`, `to` | The range picking replaces (`from` is the trigger), where the query starts, and its end (the cursor by default). |
| `options` | The completions. |
| `validFor` | While the query still matches it, the result is filtered again rather than the source asked again. |
| `filter: false` | The source has already filtered and ordered the options. |
| `placeholder` | Shown after the trigger while the query is empty. |
| `keepEmpty` | Keep the list open while nothing matches: always (`true`), or for that many characters past the last query that matched. |
| `closeOption` | End the list with an option that closes it, as Escape does: a "Close menu" row. |

A completion has a `label`, and optionally `displayLabel`, `detail`, `keywords` (more words it matches), `boost`, a `section` (`{ name, rank }`), `apply` (a string, or a function given the view and the range) and a `submenu`. Extend `Completion` with fields of your own for the view: an icon, an avatar, a shortcut.

The list ranks options with `autocompletion.matchLabel(label, query)`: a prefix first, then the start of a later word, then anywhere, then the query's letters at word starts. A keyword matches by `autocompletion.matchKeyword(keyword, query)`, only from the start of a word, so an alias the reader never sees doesn't match inside a word. A source that filters its own options (`filter: false`) can rank with them too.

## Submenus

A completion with a `submenu` (completions of its own) opens it rather than applying: Enter, Tab or a click shows its options in the list's place, named by its label, as ChatGPT's `/` Model does. Picking one of them applies it with the range of the list it came from. The option has `aria-haspopup="listbox"`, and the text's `aria-activedescendant` moves into the submenu, so focus stays in the text. Escape closes the whole list and ← → move the caret, unless `submenuKeys` is on: then → opens the highlighted option's submenu, and ← or Escape goes back to the list it opened from, with that option highlighted. An edit elsewhere keeps a submenu open; a new answer from its source goes back to the top.

The context gives `state`, `pos`, `explicit`, `textBefore()` (the cursor's block before it, at most 250 characters back, as CodeMirror's `matchBefore` reads), `matchBefore(regex)`, `trigger(chars, { spaced })` (a spaced query takes single spaces, not a line break), and `aborted`, `addEventListener("abort", …)` and `signal` for cancelling.

## Async

One query per source is in flight at a time. While it is, the last options stay up, marked pending, and typing doesn't start more. When it answers, the answer is mapped to the text typed since; if the query no longer fits `validFor`, the source is asked again. Moving the cursor out of the query aborts it and drops its answer. Enter (or Tab) pressed while a source is still answering, with nothing yet to pick, is held until the answers are in: it then picks the highlighted option, dismisses a list kept open with nothing in it (`keepEmpty`), or, if no list opens, goes on to the editor's own key handlers, as if pressed then. The browser's default for it is past by then, so a Tab no binding takes doesn't move focus. Pressed twice while waiting, it goes on once. Typing or moving the cursor lets it go. CodeMirror holds no key, and lets Enter fall through while a list is pending; here, Enter on a mention still loading picks it once it comes, rather than sending the message. Reconfiguring the editor keeps the queries in flight; destroying it aborts them.

## Keys

| Key | `autocompletion.keys.` | |
|---|---|---|
| ↑ ↓, Page Up, Page Down | `next`, `previous`, `nextPage`, `previousPage` | Move the highlight; ↑ and ↓ wrap, through the close option where the list has one; in a grid they move a row |
| → ← | `nextInRow`, `previousInRow` | In a grid (`columns` over 1), move the highlight an option; in a list they move the caret |
| Enter, Tab | `pick` | Pick the highlighted option; on the close option, or with nothing to pick, close the list |
| Home, End | `keepCaret` | Kept by a list with a close option, as a menu keeps them; otherwise they move the caret and close it |
| Escape | `close` | Close, and stay closed for the rest of the word; with `submenuKeys`, in a submenu, go back |
| → ← | `openSubmenu`, `closeSubmenu` | With `submenuKeys`: open the highlighted option's submenu, and go back from one |
| ⌃Space | `start` | Ask the sources where the cursor is |

The keys are named commands, bound above every other binding, as CodeMirror's `completionKeymap` is: while the list is open Enter picks rather than sending a message or splitting a block. Rebind one with `autocompletion.keys.pick.keys(["Mod-Enter"])`, or take it off with `.keys([])`, and its key goes on to the editor; `Command.keysOf(state, autocompletion.keys.pick)` names the key for a hint. Only Enter or Tab held while a source is still answering is read by the plugin itself, since it is pressed again as it was.

A list laid out as a grid, such as emoji twelve to a row, says how many options a row holds (`Autocomplete.List`'s `columns`, or `setCompletionList(id, { columns: 12 })`), and the keys above move through it: ↑ ↓ a row, stopping at the edges, ← → an option. It is then a `grid`, as the APG's grid popup of a combobox: put each row's `Autocomplete.Item`s in an `Autocomplete.Row`, and each item is a `gridcell`.

A list that moves its own highlight, such as emoji-components' picker grid, names itself with `setCompletionList(id, { ownKeys: true })` and listens for its keys on the editor's DOM (emoji-components' `keyboardTarget`). While it is named and open, the plugin leaves it ↑ ↓, Page Up, Page Down, Enter and Tab, and still keeps them from every other binding, so Enter neither sends nor splits a block when the grid has nothing highlighted. Escape, ⌃Space and closing stay with the plugin. The list picks with `acceptCompletionAt(index)` or a command of its own, and sets the text's `aria-controls` and `aria-activedescendant` itself. `autocompletion.optionId(id, list, index)` is the id the text's `aria-activedescendant` names for the option at `index`, for a list drawn its own way to put on each option.

## State

`autocompleteOf(state)` returns the open list, or null while it's closed: its `options`, the `highlighted` index, whether it's `pending`, the range the options replace (`from`, `queryFrom`), and in a submenu its `parent` option and the `path` of indexes to it.

| Command | Does |
|---|---|
| `openCompletion` | Asks every source where the cursor is (⌃Space). |
| `openCompletionWith(trigger)` | Types `trigger` first, after a space past a word, as one undo step: `openCompletionWith("/")` opens the `/` menu from a button, as typing `/` would. |
| `closeCompletion` | Closes the list for the rest of the word (Escape). |
| `acceptCompletion` | Picks the highlighted option. A completion whose `apply` is a function needs the view. |
| `acceptCompletionAt(index)` | Picks the option at `index`, as a click does. |
| `highlightCompletion(index)` | Highlights an option, as the pointer does. |
| `setCompletionList(id, { ifCurrent?, ownKeys?, label? })` | Names the listbox on screen, or none (`null`), bringing back the one it was mounted over; with `ifCurrent`, the list of that name goes, wherever it is. `ownKeys` leaves the list its keys (above). `label` is its `aria-label`, which announcements say. `Autocomplete.List` does this for you, and `useCompletionList({ id, label?, ownKeys? })` from `/react` for a list of your own. |

While a named listbox is open, the text has `aria-autocomplete="list"`, `aria-controls` and `aria-activedescendant`. It stays a `textbox`: it never takes `aria-expanded` or `aria-haspopup`, which a textbox doesn't allow, and its role never changes under the caret.

Focus stays in the text, and screen readers follow `aria-activedescendant` on a contenteditable unreliably, so each editor has a live region of its own, out of sight and on the page from the start. As a list opens, and as typing changes its count, it says "Blocks, 12 results" or "Blocks, no results", after the list's `label` where it has one; once the highlight rests for 150ms, "Heading 2, 3 of 12". `announce: { count(count, list), option(option, index, count, list) }` says it in other words, given the list's `label` and `state`, and `announce: false` says nothing.

The trigger and query are in a `[data-autocomplete-query]` span whose value is the trigger (`[data-autocomplete-query="@"]`), and the placeholder in `.autocomplete-placeholder`, to style as a chip.

## React

`useAutocomplete()` from `@editor-components/autocomplete/react` returns:

- `open` and `anchor`, a `VirtualAnchor` at the query's chip, for a popover.
- `popupProps`, to spread on the popover's popup, so a press in it keeps the text's focus.
- `options`, the same in `groups` by section, `pending`, and the `query` typed after the trigger.
- `highlighted` and `highlightedOption`, for a preview beside the list: `useCompletionPreview(popup, { open, highlighted, preview })` gives the preview once the highlight has moved, and its row's middle (`top`) to center it on.
- `parent` and `path`, in a submenu: the option it opened from and the indexes to it.
- `highlight(index)`, `accept(index)` and `close()`.

The unstyled parts are `Autocomplete.Root`, `List`, `Group` (named by its `GroupLabel`), `Item`, `CloseItem` (the close option's row, after the list), `Label` (the match in `<mark>`s) and `Status` (what shows while nothing does: for the eye, as the editor's live region says the count). Mark an option's hints (a shortcut, "Enter") `aria-hidden`, so its name is its label.

The hook and the parts read the nearest `Editor.Root`. For a view you own (a composer's), put `autocompletion({ sources })` in its state and render the menu under `<Editor.Provider view={view} state={state}>` from `@editor-components/react`; every source, `@`, `/` or `:`, works the same there.

```tsx fragment
const list = useAutocomplete<Block>();
<Popover.Root open={list.open}>
  <Popover.Positioner anchor={list.anchor} side="bottom" align="start">
    <Popover.Popup {...list.popupProps} initialFocus={false} finalFocus={false}>
      <Autocomplete.Root value={list}>
        <Autocomplete.List aria-label="Blocks">
          {list.groups.map((group) => (
            <Autocomplete.Group key={group.section?.name}>
              {group.section && <Autocomplete.GroupLabel>{group.section.name}</Autocomplete.GroupLabel>}
              {group.options.map(({ option, index }) => (
                <Autocomplete.Item key={option.completion.label} index={index}>
                  <option.completion.icon />
                  <Autocomplete.Label option={option} />
                </Autocomplete.Item>
              ))}
            </Autocomplete.Group>
          ))}
        </Autocomplete.List>
        <Autocomplete.Status pending="Searching…" empty="No results" />
      </Autocomplete.Root>
    </Popover.Popup>
  </Popover.Positioner>
</Popover.Root>
```

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/autocomplete` | `autocompletion`, `completionSource`, `autocompletion.keys`, `CompletionContext`, `openCompletion`, `openCompletionWith`, `closeCompletion`, `acceptCompletion`, `acceptCompletionAt`, `highlightCompletion`, `setCompletionList`, `autocompletion.optionId`, `autocompleteOf`, `autocompletion.matchLabel`, `autocompletion.matchKeyword`, `AutocompleteOptions`, `AutocompleteState`, `AnnouncedList`, `Completion`, `CompletionAnnouncements`, `CompletionListOptions`, `CompletionOption`, `CompletionResult`, `CompletionSection`, `CompletionSource`, `LabelMatch`, `LabelMatchRanges` |
| `@editor-components/autocomplete/react` | `Autocomplete.*`, `useAutocomplete`, `useCompletionList`, `useCompletionPreview`, `CompletionGroup`, `CompletionPreview`, `UseAutocomplete`, `UseCompletionListOptions`, `UseCompletionPreviewOptions` |

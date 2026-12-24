# @editor-components/autocomplete

Autocomplete for ProseMirror: a `/` menu of blocks, people after `@`, emoji after `:`. A source takes a context and returns a result, a promise of one, or null, as in [`@codemirror/autocomplete`](https://codemirror.net/docs/ref/#autocomplete).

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

A source with nothing to offer returns null at once, as `people` does before `@`. The list shows as pending until a promise settles.

Sources are a facet, so any extension can add one. `completionSource.of(people)` adds a source and turns autocomplete on; a menu can bring its own source with `useExtension`. `autocompletion({ sources, activateOnTyping, closeOnBlur, submenuKeys })` adds sources and sets the options.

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

A source's context has `state`, `pos`, `explicit` and `matchBefore(regex)`. It also has `textBefore()`, the block's text before the cursor, up to 250 characters, and `trigger(chars, { spaced })`, where a spaced query allows single spaces. `aborted`, `addEventListener("abort", …)` and `signal` handle cancelling.

A completion has a `label`. It may also have `displayLabel`, `detail`, `keywords` (more words it matches), `boost`, a `section` (`{ name, rank }`), `apply` and a `submenu`. `apply` is a string, or a function given the view and the range. Extend `Completion` with your own fields, such as an icon or an avatar.

`autocompletion.matchLabel(label, query)` ranks options: prefix, then a later word's start, then anywhere, then the query's letters at word starts. `autocompletion.matchKeyword(keyword, query)` matches only from a word's start. A source with `filter: false` can rank with both.

## Submenus

A completion with a `submenu` opens it instead of applying. Enter, Tab or a click shows the submenu in place of the list. Picking from it applies to the original list's range. The option has `aria-haspopup="listbox"`, and focus stays in the text.

By default, Escape closes the whole list and ← → move the caret. With `submenuKeys`, → opens a submenu, and ← or Escape goes back. An edit elsewhere keeps a submenu open; a new answer from the source returns to the top.

## Async

Each source has at most one query in flight. Until it answers, the last options stay up, marked pending. The answer is mapped to the text typed since; if the query no longer fits `validFor`, the source is asked again. Moving the cursor out of the query aborts it.

Enter or Tab pressed before anything can be picked waits for the answers. Then it picks the highlighted option, or closes an empty list kept open by `keepEmpty`. If no list opens, the key goes to the editor's own handlers. So Enter on a loading mention picks it instead of sending the message. A held Tab never moves focus. Pressing twice counts once; typing or moving the cursor cancels.

Reconfiguring the editor keeps queries in flight. Destroying it aborts them.

## Keys

| Key | `autocompletion.` | |
|---|---|---|
| ↑ ↓, Page Up, Page Down | `next`, `previous`, `nextPage`, `previousPage` | Move the highlight; ↑ and ↓ wrap, through the close option where the list has one; in a grid they move a row |
| ← → | `left`, `right` | In a grid (`columns` over 1), move the highlight an option; with `submenuKeys`, → opens the highlighted option's submenu and ← goes back from one; otherwise they move the caret. In right-to-left text the sides swap: ← is the next option and opens a submenu |
| Enter, Tab | `accept` | Pick the highlighted option; on the close option, or with nothing to pick, close the list |
| Home, End | `keepCaret` | Kept by a list with a close option, as a menu keeps them; otherwise they move the caret and close it |
| Escape | `close` | Close, and stay closed for the rest of the word; with `submenuKeys`, in a submenu, go back |
| ⌃Space | `open` | Ask the sources where the cursor is |

The keys are named commands, bound above every other key, so Enter picks instead of sending or splitting a block. Rebind one with `autocompletion.accept.keys(["Mod-Enter"])`, or remove it with `.keys([])`. `Command.keysOf(state, autocompletion.accept)` names the key for a hint.

A grid, such as emoji twelve to a row, sets its row length with `Autocomplete.List`'s `columns` or `autocompletion.setList(id, { columns: 12 })`. Then ↑ ↓ move a row, stopping at the edges, and ← → move an option. The list becomes a `grid`: put each row's `Autocomplete.Item`s in an `Autocomplete.Row`, and each item is a `gridcell`.

A list that moves its own highlight, such as the emoji-components picker, calls `autocompletion.setList(id, { ownKeys: true })` and listens on the editor's DOM (emoji-components' `keyboardTarget`). It then handles ↑ ↓, Page Up, Page Down, Enter and Tab, which no other binding gets. Escape, ⌃Space and closing stay with the plugin. The list picks with `autocompletion.acceptAt(index)`, and sets the text's `aria-controls` and `aria-activedescendant`. `autocompletion.optionId(id, list.path, index)` gives each option's id.

## State

`autocompletionOf(state)` returns the open list, or null. The list has its `options`, the `highlighted` index, `pending`, and the range it replaces (`from`, `queryFrom`). In a submenu, it also has the `parent` option and the `path` of indexes to it.

| Command | Does |
|---|---|
| `autocompletion.open` | Asks every source where the cursor is (⌃Space). |
| `autocompletion.openWith(trigger)` | Types `trigger` first, after a space past a word, as one undo step: `autocompletion.openWith("/")` opens the `/` menu from a button, as typing `/` would. |
| `autocompletion.close` | Closes the list for the rest of the word (Escape). |
| `autocompletion.accept` | Picks the highlighted option. A completion whose `apply` is a function needs the view. |
| `autocompletion.acceptAt(index)` | Picks the option at `index`, as a click does. |
| `autocompletion.highlight(index)` | Highlights an option, as the pointer does. |
| `autocompletion.setList(id, { ifCurrent?, ownKeys?, label? })` | Names the listbox on screen, or none (`null`), bringing back the one it was mounted over; with `ifCurrent`, the list of that name goes, wherever it is. `ownKeys` leaves the list its keys (above). `label` is its `aria-label`, which announcements say. `Autocomplete.List` does this for you, and `useCompletionList({ id, label?, ownKeys? })` from `/react` for a list of your own. |

While a named listbox is open, the text has `aria-autocomplete="list"`, `aria-controls` and `aria-activedescendant`. It stays a `textbox`, without `aria-expanded` or `aria-haspopup`, which a textbox doesn't allow.

Each editor has a hidden live region, because screen readers follow `aria-activedescendant` unreliably. It announces "Blocks, 12 results" as the list opens or changes, and "Heading 2, 3 of 12" once the highlight rests for 150ms. These are phrases (`"$1, $2 results"`, `"$1, $2 of $3"`), translated with core's `phrases` facet.

The trigger and query sit in a `[data-autocomplete-query="@"]` span, and the placeholder in `.autocomplete-placeholder`, to style as a chip.

## React

`useAutocomplete()` from `@editor-components/autocomplete/react` returns:

- `open` and `anchor`, a `VirtualAnchor` at the query's chip, for a popover.
- `popupProps`, to spread on the popover's popup, so a press in it keeps the text's focus.
- `options`, the same in `groups` by section, `pending`, and the `query` typed after the trigger.
- `highlighted` and `highlightedOption`, for a preview beside the list, with `highlightReason` and `moved`, whether a person has moved it. `useCompletionPreview(popup, { open, highlighted, preview })` gives the preview once one has, and the row's middle (`top`) to center it on.
- `parent` and `path`, in a submenu: the option it opened from and the indexes to it.
- `highlight(index, source)`, `accept(index, source)` and `close(source)`, where `source` says why (`{ reason: "pointer", event }`).

`useAutocomplete({ onOpenChange, onQueryChange, onHighlightChange })`, like `autocompletion`'s options of the same names, hears each change with its details: `details.reason` (`"input"` for typing, `"keyboard"`, `"pointer"`, `"focus-out"`) and `details.cancel()`, which keeps the list as it was.

The parts are `Autocomplete.Root`, `List`, `Group` (named by its `GroupLabel`), `Item`, `CloseItem` (the close option's row), `Label` (the match in `<mark>`s) and `Status` (shown while no options are). Mark an option's hints, such as a key, `aria-hidden`, so its name is its label.

The hook and parts read the nearest `Editor.Root`. They also work inside your own `<ProseMirror>`: put `autocompletion({ sources })` in its state and render the menu inside it.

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
| `@editor-components/autocomplete` | `autocompletion`, `completionSource`, `CompletionContext`, `autocompletion.open`, `autocompletion.openWith`, `autocompletion.close`, `autocompletion.accept`, `autocompletion.acceptAt`, `autocompletion.highlight`, `autocompletion.setList`, `autocompletion.optionId`, `autocompletionOf`, `autocompletion.matchLabel`, `autocompletion.matchKeyword`, `autocompletion.queryOf`, `autocompletion.listener`, `AutocompletionOptions`, `AutocompletionListeners`, `CompletionState`, `Completion`, `CompletionListOptions`, `CompletionOption`, `CompletionResult`, `CompletionSection`, `CompletionSource`, `LabelMatch`, `LabelMatchRanges` |
| `@editor-components/autocomplete/react` | `Autocomplete.*`, `useAutocomplete`, `useCompletionList`, `useCompletionPreview`, `CompletionGroup`, `CompletionPreview`, `UseAutocomplete`, `UseAutocompleteOptions`, `UseCompletionListOptions`, `UseCompletionPreviewOptions` |

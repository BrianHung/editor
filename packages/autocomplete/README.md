# @editor-components/autocomplete

Completions for ProseMirror from sources that answer now or later: a `/` menu of blocks, people found on a server after `@`, emoji after `:`. Its model follows [`@codemirror/autocomplete`](https://codemirror.net/docs/ref/#autocomplete): a source takes a context and returns a result, a promise of one, or null.

## Installation

```bash
npm i @editor-components/autocomplete
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";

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

const extension = union(defineBasicExtension(), defineAutocomplete({ sources: [blocks, people] }));
```

Return null synchronously where a source has nothing to offer, as `people` does before `@`; an answer that is a promise shows the list as pending until it comes.

Sources are a facet, so any extension can add one: `completionSources.of(people)` adds a source and turns autocomplete on. `autocompleteConfig.of({ activateOnTyping: false })` sets the options. `defineAutocomplete({ sources, ...options })` is the same as adding each of them.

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

A completion has a `label`, and optionally `displayLabel`, `detail`, `keywords` (more words it matches), `boost`, a `section` (`{ name, rank }`) and `apply` (a string, or a function given the view and the range). Extend `Completion` with fields of your own for the view: an icon, an avatar, a shortcut.

The context gives `state`, `pos`, `explicit`, `textBefore()`, `matchBefore(regex)`, `trigger(chars, { spaced })`, and `aborted`, `addEventListener("abort", …)` and `signal` for cancelling.

## Async

One query per source is in flight at a time. While it is, the last options stay up, marked pending, and typing doesn't start more. When it answers, the answer is mapped to the text typed since; if the query no longer fits `validFor`, the source is asked again. Moving the cursor out of the query aborts it and drops its answer. Enter (or Tab) pressed while a source is still answering, with nothing yet to pick, is held until the answers are in: it then picks the highlighted option, or, if no list opens, goes on to the text. Typing or moving the cursor lets it go. Reconfiguring the editor keeps the queries in flight; destroying it aborts them.

## Keys

| Key | |
|---|---|
| ↑ ↓, Page Up, Page Down | Move the highlight; ↑ and ↓ wrap, through the close option where the list has one |
| Enter, Tab | Pick the highlighted option; on the close option, or with nothing to pick, close the list |
| Home, End | Kept by a list with a close option, as a menu keeps them; otherwise they move the caret and close it |
| Escape | Close, and stay closed for the rest of the word |
| ⌃Space | Ask the sources where the cursor is |

While the list is open it takes these keys before any other binding, so Enter picks rather than sending a message or splitting a block.

## State

`completionStatus(state)` (`"active"`, `"pending"` or null), `openCompletion(state)`, `currentCompletions(state)`, `selectedCompletion(state)`, `completionId(state)`, and the commands, each a creator that returns a ProseMirror `Command`: `startCompletion()`, `closeCompletion()`, `acceptCompletion(index?)`, `moveCompletionSelection(forward, by)` and `setSelectedCompletion(index)`.

While the list is open the text has `aria-expanded`, `aria-haspopup="listbox"`, `aria-autocomplete="list"`, `aria-controls` and `aria-activedescendant`. The trigger and query are in a `[data-autocomplete-query]` span whose value is the trigger (`[data-autocomplete-query="@"]`), and the placeholder in `.autocomplete-placeholder`, to style as a chip.

## React

`@editor-components/autocomplete/react` has `useAutocomplete()` (whether the list is open and pending, its `groups`, the `query` typed after the trigger, the highlighted `active` option for a preview, and an `anchor` at the query's chip) and unstyled parts: `Autocomplete.Provider`, `List`, `Group`, `Item`, `CloseItem` (the close option's row, after the list), `Label` (the match in `<mark>`s) and `Status`.

```tsx
const list = useAutocomplete<Block>();
<Popover.Root open={list.open}>
  <Popover.Positioner anchor={list.anchor} side="bottom" align="start">
    <Popover.Popup initialFocus={false} finalFocus={false}>
      <Autocomplete.Provider value={list}>
        <Autocomplete.List aria-label="Blocks">
          {list.groups.map((group) => (
            <Autocomplete.Group key={group.section?.name} label={group.section?.name}>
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
      </Autocomplete.Provider>
    </Popover.Popup>
  </Popover.Positioner>
</Popover.Root>
```

# @editor-components/mentions

Inline mentions for `@editor-components/core`: people, pages, issues, channels, or any kind of your own. A mention is an atom with an `id`, a `kind` and a `label`, so it keeps pointing at the same thing when the text around it changes.

## Installation

```bash
npm i @editor-components/mentions
```

## Usage

```tsx
import { defineAutocomplete } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineMentions, mentionCompletions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";

const people = mentionCompletions({
  search: async (query, { signal }) => {
    const found = await fetch(`/people?q=${encodeURIComponent(query)}`, { signal }).then((r) => r.json());
    return found.map((person) => ({ id: person.id, kind: "person", label: person.name }));
  },
});

const extension = union(
  defineBasicExtension(),
  defineAutocomplete({ sources: [people] }),
  defineMentions({ resolvePage: (title) => findPage(title) }),
  defineMentionViews(),
);
```

Show the `@` list with `useAutocomplete()` from `@editor-components/autocomplete/react`.

| Input | Result |
|---|---|
| `@` and a pick from the list | A mention of that person, followed by a space |
| `[[Title]]` | A mention of the page `resolvePage` finds; the text stays when it finds none |
| Backspace after a mention | Deletes it whole. With `backspace: "select"`, selects it first; with `backspace: "text"`, turns it back into its text less the last character |

## The node

`mention`, with `attrs.id`, `attrs.kind` (`"person"` by default, or any string: `"group"`, `"page"`, `"issue"`, `"project"`, `"channel"`, `"date"`, a kind of your own) and `attrs.label`. Optionally, `attrs.icon` (an emoji or a picture's URL), `attrs.identifier` (an issue's `ENG-123`), `attrs.status` and `attrs.url`.

In HTML it is `<span data-mention data-kind="person" data-id="u1">@<span data-mention-label>Ada</span></span>`, with `data-icon`, `data-identifier`, `data-status` and `data-url` when set, and it reads back from the same. As plain text, such as `getText` or copied text, a mention reads as its kind's prefix, its identifier and its label: `@Ada`, `#general`, `ENG-123 Menus open at the caret`, a page's title. People, groups and dates take `@`, channels `#`, and other kinds nothing. Change the prefixes, or add kinds, with `defineMentions({ kinds: { ...defaultMentionKinds, ticket: { prefix: "!" } } })`; `mentionText(attrs, kinds)` gives the text.

## Commands

- `insertMention(attrs, range?)` puts a mention in, followed by a space. It replaces `range` if given (a completion's trigger and query), otherwise the selection.
- `deleteMentionBefore()`, `selectMentionBefore()` and `mentionBeforeToText()` are what Backspace does after a mention with `backspace` set to `"delete"` (the default), `"select"` and `"text"`. Run autocomplete's `openCompletion()` after `mentionBeforeToText()` to open the list on the text.

## Completions

`mentionCompletions({ search, trigger?, spaced? })` is a completion source for `@editor-components/autocomplete`. After `trigger` (`"@"` by default), it offers what `search(query, context)` returns, now or as a promise, in that order. A query can hold single spaces unless `spaced` is false. Picking one inserts the mention and a space. Use `context.signal` to cancel a search that's no longer needed.

For a list with sections, icons or other kinds of entries, write a source of your own and insert with `insertMention`.

For an editor not built with `@editor-components/core`, `mentionSpec({ kinds, selectable })` is the `NodeSpec` and `pageLinkRule(schema, resolvePage)` the input rule.

## React

`defineMentionViews()` draws each mention with `MentionView`: a `[data-mention]` span that reads as its plain text, `@Ada`, with `data-kind`, `data-id`, `data-status` when set, and `data-selected` while it is the selected node. Inside it, the prefix is `[data-mention-prefix]`, the icon `[data-mention-icon]` (an emoji, or an `<img>` for a URL), the identifier `[data-mention-identifier]` and the label `[data-mention-label]`. It has no classes; style it by those attributes, or with the `--editor-mention-*` tokens in `@editor-components/react`'s `content.css`.

## License

MIT.

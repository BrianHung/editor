# @editor-components/mentions

Inline mentions for `@editor-components/core`: people, pages, issues, channels, or any kind of your own. A mention is an atom with an `id`, a `kind` and a `label`, so it keeps pointing at the same thing when the text around it changes.

## Installation

```bash
npm i @editor-components/mentions
```

## Usage

```tsx
import { type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineMentions, insertMention } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";

const people: CompletionSource = (ctx) => {
  const at = ctx.trigger("@", { spaced: true });
  if (!at) return null;
  return {
    from: at.from,
    queryFrom: at.queryFrom,
    options: PEOPLE.map((person) => ({
      label: person.name,
      apply: (view, _, from, to) => insertMention({ id: person.id, kind: "person", label: person.name }, { from, to })(view.state, view.dispatch),
    })),
  };
};

const extension = union(
  defineBasicExtension(),
  defineAutocomplete({ sources: [people] }),
  defineMentions({ resolvePage: (title) => findPage(title) }),
  defineMentionViews(),
);
```

Show the `@` list with `useAutocomplete()` from `@editor-components/autocomplete/react`. The registry's `mention-menu` has sources for lists and searches, grouped by kind, with rows drawn for each.

| Input | Result |
|---|---|
| `@` and a pick from the list | A mention of that person, followed by a space |
| `[[Title]]` | A mention of the page `resolvePage` finds; the text stays when it finds none |
| Backspace after a mention | Deletes it whole. With `backspace: "select"`, selects it first; with `backspace: "text"`, turns it back into its text less the last character |

## The node

`mention`, with `attrs.id`, `attrs.kind` (`"person"` by default, or any string: `"group"`, `"page"`, `"issue"`, `"project"`, `"channel"`, `"date"`, a kind of your own) and `attrs.label`. Optionally, `attrs.icon` (an emoji or a picture's URL), `attrs.identifier` (an issue's `ENG-123`), `attrs.status`, `attrs.url` and a date's `attrs.date`.

In HTML it is `<span data-mention data-kind="person" data-id="u1">@<span data-mention-label>Ada</span></span>`, with `data-icon`, `data-identifier`, `data-status`, `data-url` and `data-date` when set, and it reads back from the same. As plain text, such as `getText` or copied text, a mention reads as its kind's prefix, its identifier and its label: `@Ada`, `#general`, `ENG-123 Menus open at the caret`, a page's title. People, groups and dates take `@`, channels `#`, and other kinds nothing. Change the prefixes, or add kinds, with `defineMentions({ kinds: { ...defaultMentionKinds, ticket: { prefix: "!" } } })`; `mentionText(attrs, kinds)` gives the text.

## Dates

A date mention is a `mention` with `kind: "date"` and the day in `attrs.date`, as ISO 8601 (`2026-12-25`): a day on the calendar, with no time or time zone, so it means the same day to every reader. Its `id` is the day too, and its `label` the day written out ("December 25, 2026"), which is what it reads as in plain text and Markdown. `MentionView` doesn't show the label: it shows the day relative to today, "Today", "Tomorrow", "Yesterday", else "Dec 12", with the year when it isn't this one ("Jan 20, 2027"), in a `<time datetime>`, and changes at midnight.

| Input | Result |
|---|---|
| `@today`, `@tomorrow`, `@yesterday` | That day |
| `@fri`, `@friday` | The coming Friday (never today) |
| `@next friday`, `@last friday` | The Friday in next week; the last one before today |
| `@in 3 days`, `@2 weeks ago` | Counted from today |
| `@dec 25`, `@25 december`, `@december 25, 2027`, `@2027-01-20` | That day; this year unless one is given |
| `/date` (the registry's slash menu) | Today, with the picker open on it |
| A click on a date mention, or Enter while it is selected | Its picker |

- `dateSuggestions(query, { today?, locale? })` gives the days an `@` query may mean, as `{ label, date }`: those whose words it starts (`tom` is Tomorrow, `next f` Next Friday), or the day it names; Today and Tomorrow while nothing is typed. The registry's `MentionMenu dates` lists them first, under "Date". `parseDate(text, { today? })` reads one day, or null; the words are English.
- `formatDate(date, { today?, locale? })` is what `MentionView` shows, from `Intl.RelativeTimeFormat` and `Intl.DateTimeFormat`, so "Demain" in French. `formatLongDate(date, { locale? })` writes the label. `toISODate(Date)` and `fromISODate(iso)` convert, by the local calendar.
- `dateMention(date, { locale? })` is a date mention's attributes. `insertDateMention({ date?, range?, open?, locale? })` puts one in (today by default) and, with `open`, opens its picker.
- `setMentionDate(pos, date)` points the date mention at `pos` at another day. `openDatePicker(pos)`, `closeDatePicker()` and `datePickerOf(state)` (`{ pos, date }` or null) are the picker's state, which `defineMentions()` keeps: it follows its mention through edits and closes when the mention goes or the selection moves away from it. `isDateMention(node)` tells one apart.

`defineMentionViews({ locale })` writes dates in a locale of your choosing; by default, the browser's. In React, `useDatePicker({ locale? })` gives `{ open, date, setDate, close, anchor }` to build a picker from, and `useToday()` today's ISO date, re-rendering at midnight. The registry's `date-picker` is one: shadcn's Base UI Calendar (react-day-picker) in a Base UI popover under the mention, and the page editor has it.

Notion, measured on a scratch page, shows a date as "@Tomorrow" in the muted mention color at weight 400, its @ fainter, and the `notion.css` style does the same. Notion also writes "Next Friday" for a day in the coming week and "December 25, 2026" in full for the rest, where `formatDate` writes "Dec 18" and "Dec 25"; and its picker has an end date, a time, a format and reminders, which this one doesn't.

## Commands

- `insertMention(attrs, range?)` puts a mention in, followed by a space. It replaces `range` if given (a completion's trigger and query), otherwise the selection.
- `deleteMentionBefore()`, `selectMentionBefore()` and `mentionBeforeToText()` are what Backspace does after a mention with `backspace` set to `"delete"` (the default), `"select"` and `"text"`. Run autocomplete's `openCompletion()` after `mentionBeforeToText()` to open the list on the text.

For an editor not built with `@editor-components/core`, `mentionSpec({ kinds, selectable })` is the `NodeSpec` and `pageLinkRule(schema, resolvePage)` the input rule.

## React

`defineMentionViews()` draws each mention with `MentionView`: a `[data-mention]` span that reads as its plain text, `@Ada`, with `data-kind`, `data-id`, `data-status` when set, and `data-selected` while it is the selected node. Inside it, the prefix is `[data-mention-prefix]`, the icon `[data-mention-icon]` (an emoji, or an `<img>` for a URL), the identifier `[data-mention-identifier]` and the label `[data-mention-label]`. It has no classes; style it by those attributes, or with the `--editor-mention-*` tokens in `@editor-components/react`'s `content.css`.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineMentionsMarkdown()` from `@editor-components/mentions/markdown`: a mention is the HTML it writes, `<span data-mention data-id="u1" data-kind="person" data-label="Ada">@Ada</span>`, so it reads back pointing at the same thing. Pass the `kinds` you gave `defineMentions`.

## License

MIT.

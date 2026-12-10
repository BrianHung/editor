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

A date mention is a `mention` with `kind: "date"` and the day in `attrs.date`, as ISO 8601 (`2026-12-25`): a day on the calendar, with no time or time zone, so it means the same day to every reader. Its `id` is the day too, and its `label` the day written out in English ("December 25, 2026", `dateLabel(date)`), which is what it reads as in plain text and Markdown. The label never depends on the writer's locale or browser, so a document's text doesn't change with who wrote it. `MentionView` doesn't show the label: it shows the day relative to today, "Today", "Tomorrow", "Yesterday", else "Dec 12", with the year when it isn't this one ("Jan 20, 2027"), in a `<time datetime>`, in the reader's locale, and changes at midnight.

| Input | Result |
|---|---|
| `@today`, `@tomorrow`, `@yesterday` | That day |
| `@fri`, `@friday`, `@this friday` | The coming Friday, one to seven days on (on a Friday, next week's) |
| `@next friday` | The Friday in next week, never the coming one: see below |
| `@last friday` | The last Friday before today |
| `@in 3 days`, `@2 weeks ago` | Counted from today; one to five digits, no sign |
| `@dec 25`, `@25 december` | Its next time from today on: on December 26, `@dec 5` is next year's |
| `@december 25, 2027`, `@2027-01-20` | That day |
| `/date` (the registry's slash menu) | Today, with the picker open on it |
| A click on a date mention, Enter while it is selected, or Alt+↓ beside it | Its picker |

`next friday` is the Friday of next week, with weeks starting on the locale's first day (`firstDayOfWeek(locale)`: Sunday in the US, Monday in France, from `Intl.Locale`'s week info, and Monday, as ISO 8601 has it, where the runtime has none). When that is also the coming Friday, as `next monday` is on a Wednesday in a week from Sunday, it is a week later, so `next friday` and `friday` are never the same day. On a Saturday in the US, `@sunday` is tomorrow and `@next sunday` a week on. Notion, measured on a scratch page on Thursday, December 10, 2026, agrees on the weekdays: `@sunday` is December 13, `@next sunday` December 20, `@next friday` December 18, and `@thursday` December 17, never today. It differs on a day without a year: its `@dec 5` is December 5, 2026, five days back, where this one gives the next December 5, 2027, so a day typed for a deadline doesn't land in the past.

Typed words are English. A day past 9999, or a count that would reach one, isn't read: `parseDate` returns null rather than a day a mention can't store.

- `dateSuggestions(query, { today?, locale? })` gives the days an `@` query may mean, as `{ label, date }`: those whose words it starts (`tom` is Tomorrow, `next f` next week's Friday), or the day it names; Today and Tomorrow while nothing is typed. Labels are the locale's, from `Intl`: "Tomorrow", "Friday, Dec 18", "Demain", "vendredi 18 déc.". The registry's `MentionMenu dates` lists them first, under "Date". `parseDate(text, { today?, locale? })` reads one day, or null.
- `formatDate(date, { today?, locale? })` is what `MentionView` shows, from `Intl.RelativeTimeFormat` and `Intl.DateTimeFormat`, so "Demain" in French. `formatLongDate(date, { locale? })` writes a day out in the locale, as the picker does. `toISODate(Date)` and `fromISODate(iso)` convert, by the local calendar; `fromISODate` is null for anything that isn't a day.
- `dateMention(date)` is a date mention's attributes, or null when `date` isn't an ISO day. `insertDateMention({ date?, range?, open? })` puts one in (today by default) and, with `open`, opens its picker.
- `setMentionDate(pos, date)` points the date mention at `pos` at another day; it doesn't apply to one that isn't an ISO day. `openDatePicker(pos)`, `closeDatePicker()`, `datePickerOf(state)` (`{ pos, date }` or null) and `hasDatePicker(state)` are the picker's state, which `defineMentions()` keeps: it follows its mention through edits, another peer's too, even from a binding that writes a remote edit as one step over the whole document (y-prosemirror), and closes when the mention goes or the selection moves away from it here. `isDateMention(node)` tells one apart.

`defineMentions({ locale })` sets the locale dates are shown in, once, for the view, the `@` list and the picker; `mentionLocaleOf(state)` reads it, and without it they use the runtime's. In React, `useDatePicker()` gives `{ open, date, locale, setDate, close, anchor, popupProps }` to build a picker from, and throws without `defineMentions()`; spread `popupProps` on the popup, and focus leaving both it and the text closes the picker. The chip is a button with `aria-haspopup="dialog"` and `aria-expanded`. `useToday()` is today's ISO date from one store shared by every date on the page, with one timer to midnight; it is null on the server and while the page hydrates, where the reader's day isn't known, and a date shows its label until the next render. The registry's `date-picker` is one: shadcn's Base UI Calendar (react-day-picker), its weeks from the locale's first day, in a Base UI popover under the mention, and the page editor has it.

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

# @editor-components/mentions

Inline mentions for `@editor-components/core`: people, pages, issues, channels, dates or a kind of your own. A mention is an atom with an `id`, a `kind` and a `label`, so it keeps its target when the text around it changes.

## Installation

```bash
npm install @editor-components/mentions
```

## Usage

```tsx
import { type CompletionSource, autocompletion } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { mentions as mentionCommands } from "@editor-components/mentions";
import { mentions } from "@editor-components/mentions/react";

const people: CompletionSource = (ctx) => {
  const at = ctx.trigger("@", { spaced: true });
  if (!at) return null;
  return {
    from: at.from,
    queryFrom: at.queryFrom,
    options: PEOPLE.map((person) => ({
      label: person.name,
      apply: (view, _, from, to) => mentionCommands.insert({ id: person.id, kind: "person", label: person.name }, { from, to })(view.state, view.dispatch),
    })),
  };
};

const extension = union(
  basicSetup(),
  autocompletion({ sources: [people] }),
  mentions({ resolvePage: (title) => findPage(title) }),
);
```

Show the `@` list with `useAutocomplete()` from `@editor-components/autocomplete/react`. The registry's `mention-menu` has sources for lists and searches, grouped by kind, with a row style for each.

| Input | Result |
|---|---|
| `@` and a pick from the list | A mention of that person, followed by a space |
| `[[Title]]` | A mention of the page `resolvePage` finds; the text stays when it finds none |
| Backspace after a mention | Deletes it whole. With `backspace: "select"`, selects it first; with `backspace: "text"`, turns it back into its text less the last character |
| A web address pasted over no selection, then Mention (with `resolveLink`) | A mention of the page: its site's icon and its title |

## Links

A link mention has `kind: "link"`, the address in `attrs.url` and as its id, and the page's title as its label. `mentions({ resolveLink })` adds Mention to the menu under a pasted link (`link.pasteChoice` from `@editor-components/extensions/link`; the registry's `paste-menu` shows it).

```ts fragment
mentions({
  // Your server reading the page's <title> and icon; the editor never fetches anything itself.
  resolveLink: async (url, signal) => {
    const res = await fetch(`/api/unfurl?url=${encodeURIComponent(url)}`, { signal });
    return res.ok ? res.json() : null; // { title, icon? }
  },
});
```

`resolveLink(url, signal)` returns a value or a promise. Until then, the mention shows the host with `data-loading`; on failure or no title, it shows the address. Only `https:` icons are kept. Undo turns the mention back into the link. Each address is resolved once per editor, by the peer that made the mention, or when a document opens with unresolved mentions. In read-only text, a click opens the page in a new tab.

## The node

The node is `mention`, with `attrs.id`, `attrs.label` and `attrs.kind` (`"person"` by default, or any string such as `"page"`, `"issue"`, `"channel"`, `"date"` or `"link"`). Optional attributes are `attrs.icon` (an emoji or image URL), `attrs.identifier` (an issue's `ENG-123`), `attrs.status`, `attrs.url`, and a date's `attrs.date`, `attrs.end`, `attrs.timeZone` and `attrs.format`.

In HTML it is `<span data-node="mention" data-kind="person" data-id="u1">@<span data-slot="mention-label">Ada</span></span>`. Each optional attribute is a `data-*` attribute when set, and an empty `data-label` marks an unlabeled mention. The same HTML parses back.

As plain text, in `textOf` or a copy, a mention is its kind's prefix, identifier and label, or its `url` without a label: `@Ada`, `#general`, `ENG-123 Menus open at the caret`. People, groups and dates use `@`, channels `#`, and other kinds no prefix. Change prefixes or add kinds with `mentions({ kinds: { ...mentions.defaultKinds, ticket: { prefix: "!" } } })`; `textOf` uses them.

## Dates

Dates are a separate entry, `@editor-components/mentions/dates`, so other editors don't load them. Add `dateMentions()` beside `mentions()`. In React, import both from `/react`, where `dateMentions()` draws every mention:

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { dateMentions, mentions } from "@editor-components/mentions/react";

const extension = union(basicSetup(), mentions(), dateMentions({ locale: "fr-FR" }));
```

Everything below comes from `/dates`, except `useDatePicker()` and `DateMentionView` from `/react`. Without `dateMentions()`, a date mention shows its written-out label.

A date mention has `kind: "date"` and its date in `attrs.date`, in ISO 8601. It is one of two kinds:

- **A day** (`2026-12-25`), with no time or zone.
- **A time** (`2026-12-25T15:00-08:00`), to the minute, with its UTC offset. `dateMentions.dayAndTime(iso, timeZone?)` returns its day and clock time in a zone.

- `attrs.end` holds a range's end, of the same kind and not before the start.
- `attrs.timeZone`, an IANA zone such as `"Asia/Tokyo"`, shows times in that zone, named. Without it, readers see their own zone.
- `attrs.format` sets how days are written: `"relative"` (the default, stored as null), `"full"` ("December 25, 2026"), or `"month-day-year"`, `"day-month-year"` and `"year-month-day"` ("12/25/2026").

A `DateValue` is `{ date, end?, timeZone?, format? }`; ends given in reverse are swapped.

The `id` is the date, or an ISO 8601 range (`2026-12-09/2026-12-12`). The `label` is the date written out in English, with a time at its original offset and a range's end after an arrow: "December 25, 2026 3:00 PM UTC-8" (`dateMentions.label(value)`). Plain text and Markdown use the label, which never depends on locale.

`DateMentionView` shows the date relative to today instead:

- "Today", "Tomorrow", "Yesterday", or "Dec 12", with the year when it isn't this year ("Jan 20, 2027").
- A time follows in the reader's locale ("Today 3:00 PM").
- A range uses an arrow, and an end on the same day shows only its time ("Today 3:00 PM → 4:00 PM", "Today 11:30 PM → Tomorrow 12:30 AM").

Each end is a `<time datetime>`. The day is computed where it is shown, so it changes at midnight.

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
| End date, in the picker | A range, ending on the same day (an hour on, with times); the calendar then picks both ends |
| Include time, in the picker | 9:00 AM to the start and 10:00 AM to an end, in a time field each; off, the days alone |
| A new start time | The end moves with it, keeping the range's length |

`next friday` is the Friday of next week. Weeks start on the locale's first day, from `dateMentions.firstDayOfWeek(locale)`: Sunday in the US, Monday in France, and Monday (as in ISO 8601) where `Intl.Locale` has no week info. `next friday` never equals `friday`: when they would match, it moves a week later. A day without a year is always the next one, never in the past.

Typed words are English. A day past the year 9999 suggests nothing, because a mention can't store it.

- `dateMentions.suggestions(query, { today?, locale? })` returns the days an `@` query may mean, as `{ label, date }`. It matches word starts (`tom`, `next f`) or a named day, and offers Today and Tomorrow for an empty query. Labels are localized with `Intl` ("Demain", "vendredi 18 déc.").
- `dateMentions.formatRange(value, { today?, locale? })` returns what `DateMentionView` shows, as `{ start, end }`. `dateMentions.label(value)` returns the English label. `dateMentions.formatLong(date, { locale? })` writes a day out in the locale, as the picker does.
- `dateMentions.toISO(Date)` and `dateMentions.fromISO(iso)` convert using the local calendar. `dateMentions.fromISO` returns null for anything that isn't a day.
- `dateMentions.attrsFor(value)` returns a date mention's attributes, or null when `value` isn't a date. `dateMentions.dateOf(node)` reads `{ date, end, timeZone, format }`.
- `dateMentions.insert(date, { range?, open? })` inserts a date mention and, with `open`, opens its picker. `dateMentions.insertToday` inserts today with the picker open, as `/date` does.
- `dateMentions.setDate(value, pos?)` changes the date mention at `pos`, by default the one with the open picker or the selected one. `value` is an ISO string, a `DateValue` (omitted fields are kept) or a picker `DateChange`. The changes are:
  - `{ days: { from, to? } }` from the calendar, keeping times
  - `{ time, of? }`
  - `{ includeEnd }` and `{ includeTime }`
  - `{ format }`
  - `{ timeZone }`, which keeps the clock time in the new zone
- `dateMentions.openPickerAt(pos)` opens the picker on the date mention at `pos`. `dateMentions.closePicker` closes it, and `dateMentions.pickerOf(state)` returns `{ pos, date, end, timeZone, format }` or null. The picker follows its mention through edits, including remote ones, and closes when the mention is deleted or the selection leaves it.

`dateMentions({ locale })` sets the locale for the view, the `@` list and the picker. `dateMentions.localeOf(state)` reads it; without one, the runtime's locale applies.

In React, `useDatePicker()` returns `{ open, value, locale, setDate, change, close, anchor, popupProps, partProps }` for building a picker. It throws without `dateMentions()`. `setDate` sets the date and closes; `change` applies a `DateChange` and stays open. Spread `popupProps` on the popup and `partProps` on any popup inside it, such as a select's list. The picker closes when focus leaves all of them and the text.

`DateMentionView` draws a date as a button with `aria-haspopup="dialog"` and `aria-expanded`. On the server and during hydration, a date shows its label until the next render.

The registry's `date-picker` is a popover under the mention with the written-out date, a time field, shadcn's Calendar, switches for End date and Include time, and selects for format and time zone. The arrow keys move between days and Enter picks one; Escape returns focus to the text. Picking a day for a date with no end or times closes it.

Not included:

- **Reminders.** Keep them in your app, keyed by the mention's `date`.
- **A 12- or 24-hour choice.** Times follow the locale.

## Commands

- `mentions.insert(attrs, range?)` inserts a mention and a space. It replaces `range` if given, or else the selection.
- `mentions.unmentionBackward` is Backspace after a mention when `backspace` is `"text"`. It turns the mention back into text, minus the last character. Run `autocompletion.open` after it to reopen the list.

For an editor not built with `@editor-components/core`, `mentions.spec({ kinds, selectable })` returns the `NodeSpec`.

## React

`mentions()` from `/react` draws each mention with `MentionView` (`mentions.views` alone). It is a `[data-node=mention]` span with `data-kind`, `data-id`, `data-status`, `data-selected` and `data-loading`. Inside are `[data-slot=mention-prefix]`, `[data-slot=mention-icon]` (an emoji, or an `<img>` for a URL), `[data-slot=mention-identifier]` and `[data-slot=mention-label]`. It has no classes; style these attributes over `@editor-components/mentions/styles.css`. `dateMentions()` uses `DateMentionView` instead (see Dates).

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `mentions()` adds its Markdown rules (`mentions.markdown({ kinds })`). A mention is written as its HTML, so it reads back with the same target. Pass the `kinds` you gave `mentions`.

## License

MIT.

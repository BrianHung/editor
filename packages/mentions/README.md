# @editor-components/mentions

Inline mentions for `@editor-components/core`: people, pages, issues, channels, dates, or any kind of your own. A mention is an atom with an `id`, a `kind` and a `label`, so it keeps pointing at the same thing when the text around it changes.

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

Show the `@` list with `useAutocomplete()` from `@editor-components/autocomplete/react`. The registry's `mention-menu` has sources for lists and searches, grouped by kind, with rows drawn for each.

| Input | Result |
|---|---|
| `@` and a pick from the list | A mention of that person, followed by a space |
| `[[Title]]` | A mention of the page `resolvePage` finds; the text stays when it finds none |
| Backspace after a mention | Deletes it whole. With `backspace: "select"`, selects it first; with `backspace: "text"`, turns it back into its text less the last character |
| A web address pasted over no selection, then Mention (with `resolveLink`) | A mention of the page: its site's icon and its title |

## Links

A mention of a web page is a `mention` with `kind: "link"`, its address in `attrs.url` (and as its id), and the page's title as its label. Notion's paste menu makes one, and so does `mentions({ resolveLink })`: it adds "Mention" to the menu under a pasted link (`link.pasteChoice` from `@editor-components/extensions/link`; the registry's `paste-menu` shows it).

```ts fragment
mentions({
  // Your server reading the page's <title> and icon; the editor never fetches anything itself.
  resolveLink: async (url, signal) => {
    const res = await fetch(`/api/unfurl?url=${encodeURIComponent(url)}`, { signal });
    return res.ok ? res.json() : null; // { title, icon? }
  },
});
```

`resolveLink(url, signal)` may answer at once or with a promise. Until it does, the mention has no label and shows the address's host (`prosemirror.net`, with `data-loading`); when it fails, or answers null or no title, it shows the address. Only `https:` icons are kept. The title goes in outside the undo history, so undo takes the mention back to the link. Each address is asked once per editor; only the peer that made the mention asks, and a document opened with mentions still waiting asks for them. Where the text can't be edited, a click on one opens the page in a new tab.

## The node

`mention`, with `attrs.id`, `attrs.kind` (`"person"` by default, or any string: `"group"`, `"page"`, `"issue"`, `"project"`, `"channel"`, `"date"`, `"link"`, a kind of your own) and `attrs.label`. Optionally, `attrs.icon` (an emoji or a picture's URL), `attrs.identifier` (an issue's `ENG-123`), `attrs.status`, `attrs.url`, and a date's `attrs.date`, `attrs.end`, `attrs.timeZone` and `attrs.format`.

In HTML it is `<span data-node="mention" data-kind="person" data-id="u1">@<span data-slot="mention-label">Ada</span></span>`, with `data-icon`, `data-identifier`, `data-status`, `data-url`, `data-date`, `data-end`, `data-time-zone` and `data-format` when set, and an empty `data-label` when it has no label of its own (an untitled link, which shows its address), and it reads back from the same. As plain text, such as `textOf` or copied text, a mention reads as its kind's prefix, its identifier and its label (or its `url` without one): `@Ada`, `#general`, `ENG-123 Menus open at the caret`, a page's title. People, groups and dates take `@`, channels `#`, and other kinds nothing. Change the prefixes, or add kinds, with `mentions({ kinds: { ...mentions.defaultKinds, ticket: { prefix: "!" } } })`, and `textOf` reads them.

## Dates

Dates are their own entry, `@editor-components/mentions/dates`, so an editor with `@` mentions alone doesn't load their parsing, formatting and picker. Add `dateMentions()` beside `mentions()`; in React, both from `/react`, whose `dateMentions()` draws every mention in place of `mentions()`' views:

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { dateMentions, mentions } from "@editor-components/mentions/react";

const extension = union(basicSetup(), mentions(), dateMentions({ locale: "fr-FR" }));
```

Everything in this section but `useDatePicker()` and `DateMentionView` (from `/react`) is imported from `/dates`; `dateMentions()` is in both, without and with its views. Without it, a date mention in a document is still a `mention`, and reads and shows as its label, written out.

A date mention is a `mention` with `kind: "date"` and its date in `attrs.date`, as ISO 8601. It is one of two kinds, and never ambiguous:

- **A day** (`2026-12-25`): a day on the calendar, with no time or time zone, so it means the same day to every reader.
- **A time** (`2026-12-25T15:00-08:00`): to the minute, with its offset from UTC, so it is the same moment to every reader. `dateMentions.dayAndTime(iso, timeZone?)` reads the day and clock time it is somewhere.

A range has its end in `attrs.end`, of the same kind and not before the start. `attrs.timeZone` (an IANA zone, `"Asia/Tokyo"`) is where its times are shown, with the zone's name; without one, each reader sees them in their own zone, unnamed. `attrs.format` is how its days are written: `"relative"` (the default, stored as null), `"full"` ("December 25, 2026"), or `"month-day-year"`, `"day-month-year"` and `"year-month-day"` ("12/25/2026"), Notion's formats. `dateMentions.setDate` and the picker keep a `DateValue` (`{ date, end?, timeZone?, format? }`) in that one form, the ends swapped if the end comes first.

Its `id` is the date, or a range as ISO 8601 writes one (`2026-12-09/2026-12-12`), and its `label` the date written out in English, a time at the offset it was written with ("December 25, 2026 3:00 PM UTC-8", `dateMentions.label(value)`), and a range's end after an arrow. That is what it reads as in plain text and Markdown. The label never depends on the writer's locale or browser, so a document's text doesn't change with who wrote it. `DateMentionView` doesn't show the label: it shows the date relative to today, "Today", "Tomorrow", "Yesterday", else "Dec 12", with the year when it isn't this one ("Jan 20, 2027"); its time after it in the reader's locale ("Today 3:00 PM"); and a range with an arrow, an end on the same day as its time alone ("Today 3:00 PM → 4:00 PM", "Today 11:30 PM → Tomorrow 12:30 AM"). Each end is a `<time datetime>`. Which day a time is on is worked out where it is shown, so it changes at midnight, and a time late in one zone can be tomorrow in another.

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

`next friday` is the Friday of next week, with weeks starting on the locale's first day (`dateMentions.firstDayOfWeek(locale)`: Sunday in the US, Monday in France, from `Intl.Locale`'s week info, and Monday, as ISO 8601 has it, where the runtime has none). When that is also the coming Friday, as `next monday` is on a Wednesday in a week from Sunday, it is a week later, so `next friday` and `friday` are never the same day. On a Saturday in the US, `@sunday` is tomorrow and `@next sunday` a week on. Notion, measured on a scratch page on Thursday, December 10, 2026, agrees on the weekdays: `@sunday` is December 13, `@next sunday` December 20, `@next friday` December 18, and `@thursday` December 17, never today. It differs on a day without a year: its `@dec 5` is December 5, 2026, five days back, where this one gives the next December 5, 2027, so a day typed for a deadline doesn't land in the past.

Typed words are English. A day past 9999, or a count that would reach one, isn't read: it suggests nothing rather than a day a mention can't store.

- `dateMentions.suggestions(query, { today?, locale? })` gives the days an `@` query may mean, as `{ label, date }`: those whose words it starts (`tom` is Tomorrow, `next f` next week's Friday), or the day it names; Today and Tomorrow while nothing is typed. Labels are the locale's, from `Intl`: "Tomorrow", "Friday, Dec 18", "Demain", "vendredi 18 déc.". The registry's `MentionMenu dates` lists them first, under "Date".
- `dateMentions.formatRange(value, { today?, locale? })` is what `DateMentionView` shows, its two ends apart as `{ start, end }`, from `Intl.RelativeTimeFormat` and `Intl.DateTimeFormat`, so "Demain 15:00" in French. `dateMentions.label(value)` is the label it is in plain text and Markdown, always in English ("December 25, 2026"). `dateMentions.formatLong(date, { locale? })` writes a day out in the locale, as the picker does. `dateMentions.toISO(Date)` and `dateMentions.fromISO(iso)` convert, by the local calendar; `dateMentions.fromISO` is null for anything that isn't a day.
- `dateMentions.attrsFor(value)` is a date mention's attributes, or null when `value` isn't a date. `dateMentions.insert(date, { range?, open? })` puts one in and, with `open`, opens its picker; `dateMentions.insertToday` puts today in with its picker open, as `/date` does. `dateMentions.dateOf(node)` reads one's `{ date, end, timeZone, format }`.
- `dateMentions.setDate(value, pos?)` points the date mention at `pos` (by default the one the picker is open on, or the selected one) at another date, an ISO string or a `DateValue` whose fields left out are kept, or makes a picker's change, a `DateChange`; it doesn't apply to what isn't a date. The changes are `{ days: { from, to? } }` from the calendar, keeping times; `{ time, of? }`; `{ includeEnd }`; `{ includeTime }`; `{ format }`; `{ timeZone }`, which keeps what the clock reads there. `dateMentions.insertToday` opens the picker on today, and `dateMentions.openPickerAt(pos)` on the date mention at `pos`; `dateMentions.closePicker` and `dateMentions.pickerOf(state)` (`{ pos, date, end, timeZone, format }` or null) are the picker's state, which `dateMentions()` keeps: it follows its mention through edits, another peer's too, even from a binding that writes a remote edit as one step over the whole document (y-prosemirror), and closes when the mention goes or the selection moves away from it here.

`dateMentions({ locale })` sets the locale dates are shown in, once, for the view, the `@` list and the picker; `dateMentions.localeOf(state)` reads it, and without it they use the runtime's. In React, `useDatePicker()` gives `{ open, value, locale, setDate, change, close, anchor, popupProps, partProps }` to build a picker from, and throws without `dateMentions()`: `setDate` sets the date and closes, `change` makes a `DateChange` and keeps it open. Spread `popupProps` on the popup and `partProps` on any popup of its own (a select's list); focus leaving all of them and the text closes the picker. `DateMentionView` draws a date's chip as a button with `aria-haspopup="dialog"` and `aria-expanded`. Every date on the page reads today from one store, with one timer to midnight; on the server and while the page hydrates, where the reader's day isn't known, a date shows its label until the next render. The registry's `date-picker` is one, laid out as Notion's: the date written out with a time field while it has times, shadcn's Base UI Calendar (react-day-picker, picking a range while it has an end) with its weeks from the locale's first day, switches (Base UI's `Switch`) for End date and Include time, and selects (Base UI's `Select`) for the format and, with times, the time zone, all in a Base UI popover under the mention. Arrows move between days and Enter picks one; Tab goes through the rest; Escape gives focus back to the text. A day picked for a date with neither an end nor times closes it. The page editor has it, and the `date-picker` example shows it.

Notion, measured on a scratch page, shows a date as "@Tomorrow" in the muted mention color at weight 400, its @ fainter, and the `notion.css` style does the same. Notion also writes "Next Friday" for a day in the coming week and "December 25, 2026" in full for the rest, where `DateMentionView` writes "Dec 18" and "Dec 25". Its picker's end date, time, format and time zone are here; these aren't:

- **Reminders.** A reminder needs a host to send it at the time (a server, a notification), which an editor can't do, so there is no reminder attribute or menu. Keep reminders in your app, keyed by the mention's `date`.
- **A 12- or 24-hour choice.** Times are written as the locale writes them.

## Commands

- `mentions.insert(attrs, range?)` puts a mention in, followed by a space. It replaces `range` if given (a completion's trigger and query), otherwise the selection.
- `mentions.unmentionBackward` is what Backspace does after a mention with `backspace` set to `"text"`: the mention back to text, less its last character. Run autocomplete's `autocompletion.open` after it to open the list on the text.

For an editor not built with `@editor-components/core`, `mentions.spec({ kinds, selectable })` is the `NodeSpec`.

## React

`mentions()` from `/react` draws each mention with `MentionView` (`mentions.views` alone): a `[data-node=mention]` span that reads as its plain text, `@Ada`, with `data-kind`, `data-id`, `data-status` when set, `data-selected` while it is the selected node, and `data-loading` while a mention of a web page waits for its title. Inside it, the prefix is `[data-slot=mention-prefix]`, the icon `[data-slot=mention-icon]` (an emoji, or an `<img>` for a URL), the identifier `[data-slot=mention-identifier]` and the label `[data-slot=mention-label]`. It has no classes; style it by those attributes, or with the `--editor-mention-*` tokens that `@editor-components/mentions/styles.css` reads. A date mention shows its label, written out; with dates, `dateMentions()` from `/react` draws every mention with `DateMentionView`, which is `MentionView` with dates relative to today (see Dates).

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `mentions()` brings its Markdown rules (`mentions.markdown({ kinds })`): a mention is the HTML it writes, `<span data-node="mention" data-id="u1" data-kind="person" data-label="Ada">@Ada</span>`, so it reads back pointing at the same thing. Pass the `kinds` you gave `mentions`.

## License

MIT.

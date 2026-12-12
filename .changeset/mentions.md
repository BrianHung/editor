---
"@editor-components/mentions": minor
---

First release. Inline mentions of people, pages or any kind of your own: an atom with an `id`, a `kind` and a `label`. `defineMentions({ resolveLink })` turns a pasted address into a link mention. Date mentions are their own entry, `/dates`, so `@` mentions alone don't load them: `defineDateMentions({ locale })` keeps an ISO day or time, an optional end, format and time zone, shown relative to today in that locale by `defineDateMentionViews()` in `/react`, with a date picker's state (`useDatePicker()` in `/react`). Markdown rules in `/markdown`.

Breaking: dates moved from the root entry to `@editor-components/mentions/dates`: `defineMentions({ locale })` is `defineDateMentions({ locale })`, which also adds the date picker `defineMentions()` used to, and `dateMention`, `insertDateMention`, `setMentionDate`, `changeMentionDate`, `closeDatePicker`, `datePickerOf`, `dateValueOf`, `hasDatePicker`, `mentionLocaleOf` and the date helpers (`dateSuggestions`, `formatDateRange`, `formatLongDate`, `dateLabel`, `dayAndTime`, `firstDayOfWeek`, `toISODate`, `fromISODate`, `isDateFormat`, `dateFormats`) are imported from there. In React, `MentionView` shows a date as its label; `defineDateMentionViews()` (`DateMentionView`) shows it relative to today and opens its picker.

Breaking: `deleteMentionBefore` and `selectMentionBefore` (use `defineMentions({ backspace })`), `pageLinkRule` (use `defineMentions({ resolvePage })`), `openDatePicker` (use `insertToday`), `isDateMention`, `isLinkMention`, `linkMention`, `formatDate` (use `formatDateRange`), `parseDate`, `normalizeDate`, `toISODateTime`, `fromISODateTime` and `isTimeZone`, and `useToday` from `/react`, are no longer exported.

`defineDateMentions()` adds the `"date"` block type to the `blockTypes` facet (`@editor-components/extensions/block-types`), so a `/` menu offers a date only where dates are.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeDatePicker`, `mentionBeforeToText` are now `Command` values, so write `closeDatePicker(state, dispatch)` and bind `closeDatePicker` in a keymap, not `closeDatePicker()`.

Breaking: `insertDateMention(date, { range?, open? })` takes the date first and needs it (was `insertDateMention({ date?, range?, open? })`), and `insertToday` puts today in with its picker open, as `/date` does.

A paste that brings many mentions of pages looks each one up, however many: lookups are heard of per transaction, as CodeMirror's `updateListener` hears them, rather than queued in plugin state, and the date picker follows its mention through a whole-document replace by core's `changedMapping`.

A link mention pasted while the editor was behind its log (a gap, whose changes are unknown) is looked up: across a gap every mention still without a title is.

The date picker follows its mention by the change's mapping alone: an edit delivered as one replace that spans the mention (another peer typing on both sides of it at once) closes the picker, rather than guessing which of the day's mentions it was.
The date picker reads focus from the editor's own document.

The date picker maps its mention with one association: a replace keeps the start of what it replaced either way.

Breaking: `linkHost` is no longer exported.

Breaking: `setMentionDate` and `changeMentionDate` fail on the date the mention has.

`MentionView` shows a mention with no label by its `url` (`mentionLabel`), as its HTML and plain text do, where a page mention without one drew an empty chip.

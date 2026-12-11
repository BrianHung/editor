---
"@editor-components/mentions": minor
---

First release. Inline mentions of people, pages or any kind of your own: an atom with an `id`, a `kind` and a `label`. Date mentions keep an ISO day or time, an optional end, format and time zone, show relative to today in the locale `defineMentions({ locale })` sets, and come with a date picker's state (`useDatePicker()` in `/react`). `defineMentions({ resolveLink })` turns a pasted address into a link mention. Markdown rules in `/markdown`.

Breaking: `deleteMentionBefore` and `selectMentionBefore` (use `defineMentions({ backspace })`), `pageLinkRule` (use `defineMentions({ resolvePage })`), `openDatePicker` (use `insertDateMention({ open: true })`), `isDateMention`, `isLinkMention`, `linkMention`, `formatDate` (use `formatDateRange`), `parseDate`, `normalizeDate`, `toISODateTime`, `fromISODateTime` and `isTimeZone`, and `useToday` from `/react`, are no longer exported.

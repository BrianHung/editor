---
"@editor-components/mentions": minor
"@editor-components/react": patch
---

Date mentions: a `mention` of `kind: "date"` keeps its day as ISO 8601 in a new `date` attribute (`data-date` in HTML and Markdown), and `MentionView` shows it relative to today ("Today", "Tomorrow", "Dec 12", "Jan 20, 2027"), in the locale (`defineMentionViews({ locale })`), changing at midnight. `dateSuggestions` and `parseDate` read `@today`, `@tomorrow`, `@yesterday`, weekdays, `@next friday`, `@in 3 days` and `@dec 25`; `formatDate`, `formatLongDate`, `toISODate` and `fromISODate` write and convert. `insertDateMention({ open })` and `setMentionDate` put one in and move it, and `defineMentions()` keeps a date picker's state (`openDatePicker`, `closeDatePicker`, `datePickerOf`), opened by a click on a date or Enter while one is selected. `useDatePicker()` and `useToday()` in `/react`. The registry adds `calendar` (shadcn's Base UI Calendar) and `date-picker`, `MentionMenu dates`, and `/date` in the slash menu. `notion.css` draws dates at weight 400, as Notion does.

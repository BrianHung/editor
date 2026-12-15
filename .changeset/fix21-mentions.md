---
"@editor-components/mentions": minor
---

Breaking (API freeze): `setMentionDate(value, pos?)` (was `(pos, value)`), the picker's mention or the selected one by default. New: `openDatePickerAt(pos)`. `formatDate` is gone from the source (it was never exported).

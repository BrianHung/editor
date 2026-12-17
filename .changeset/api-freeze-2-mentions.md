---
"@editor-components/mentions": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `setMentionDate(pos, value)` takes a `DateChange` as well as a date, and `changeMentionDate` is gone; `mentionBeforeToText` is `unmentionBackward`; `hasDatePicker` is no longer exported from `/dates`.

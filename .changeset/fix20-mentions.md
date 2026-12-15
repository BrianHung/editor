---
"@editor-components/mentions": minor
---

Breaking (API freeze): `useDatePicker().close` takes `close({ focus })`, and `dateMention` is `dateMentionAttrs`. A link mention gets its page title in the view, comment and suggest modes; deleting the date mention whose picker is open closes the picker.

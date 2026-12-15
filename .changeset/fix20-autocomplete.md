---
"@editor-components/autocomplete": patch
---

`Autocomplete.Item` runs the app's `onClick` and `onMouseMove` first, and does nothing when they prevent the default.

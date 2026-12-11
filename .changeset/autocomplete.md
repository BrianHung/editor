---
"@editor-components/autocomplete": minor
---

First release. Completions from sources that answer now or later, on CodeMirror's model: a `completionSources` facet, `defineAutocomplete`, and headless `Autocomplete` parts and `useAutocomplete()` in `/react`, which work outside `Editor.Root` through `Editor.Provider`. Submenus (`openCompletionSubmenu`, `closeCompletionSubmenu`), lists that own their keys (`setCompletionList(id, { ownKeys: true })`, for a picker grid), and a live region per editor that announces counts and the highlighted option (`defineAutocomplete({ announce })`). The text keeps the ARIA a combobox's textbox allows.

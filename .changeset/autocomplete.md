---
"@editor-components/autocomplete": minor
---

First release. Completions from sources that answer now or later, on CodeMirror's model: a `completionSources` facet, `defineAutocomplete`, and headless `Autocomplete` parts and `useAutocomplete()` in `/react`, which work outside `Editor.Root` through `Editor.Provider`. `openCompletion({ trigger })` types a trigger and opens the list its sources answer, for a button that opens a menu. Submenus (an option's `submenu`), lists that own their keys (`setCompletionList(id, { ownKeys: true })`, for a picker grid), and a live region per editor that announces counts and the highlighted option (`defineAutocomplete({ announce })`). The text keeps the ARIA a combobox's textbox allows.

Breaking: `moveCompletionHighlight`, `openCompletionSubmenu` and `closeCompletionSubmenu` are no longer exported; the open list's keys run them, and `useAutocomplete()` highlights, picks and closes from React.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeCompletion` is now `Command` values, so write `closeCompletion(state, dispatch)` and bind `closeCompletion` in a keymap, not `closeCompletion()`.

The open list's keys are named commands, `completionKeys` (`start`, `next`, `previous`, `nextPage`, `previousPage`, `pick`, `close`, `openSubmenu`, `closeSubmenu`, `keepCaret`), bound at the highest priority as CodeMirror's `completionKeymap` is, so a host can rebind or unbind any of them (`completionKeys.pick.bind(["Mod-Enter"])`). The plugin reads only Enter or Tab held while a source is answering.

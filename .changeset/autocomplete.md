---
"@editor-components/autocomplete": minor
---

First release. Completions from sources that answer now or later, on CodeMirror's model: a `completionSources` facet, `defineAutocomplete`, and headless `Autocomplete` parts and `useAutocomplete()` in `/react`, which work outside `Editor.Root` through `Editor.Provider`. `openCompletionWith(trigger)` types a trigger and opens the list its sources answer, for a button that opens a menu. Submenus (an option's `submenu`), lists that own their keys (`setCompletionList(id, { ownKeys: true })`, for a picker grid), and a live region per editor that announces counts and the highlighted option (`defineAutocomplete({ announce })`). The text keeps the ARIA a combobox's textbox allows.

Breaking: `moveCompletionHighlight`, `openCompletionSubmenu` and `closeCompletionSubmenu` are no longer exported; the open list's keys run them, and `useAutocomplete()` highlights, picks and closes from React.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeCompletion` is now `Command` values, so write `closeCompletion(state, dispatch)` and bind `closeCompletion` in a keymap, not `closeCompletion()`.

The open list's keys are named commands, `completionKeys` (`start`, `next`, `previous`, `nextPage`, `previousPage`, `pick`, `close`, `openSubmenu`, `closeSubmenu`, `keepCaret`), bound at the highest priority as CodeMirror's `completionKeymap` is, so a host can rebind or unbind any of them (`completionKeys.pick.bind(["Mod-Enter"])`). The plugin reads only Enter or Tab pressed on a list that waits for a source with nothing yet to pick: it is held until the answer, then picks, dismisses a list kept open empty, or, where no list opens, goes on to the text.

Breaking: a command creator always takes an argument. `openCompletion` and `acceptCompletion` are `Command` values (⌃Space; Enter and Tab), and their other forms are creators of their own: `openCompletionWith(trigger)` types a trigger first, for a button that opens a menu (was `openCompletion({ trigger })`), and `acceptCompletionAt(index)` picks an option by index (was `acceptCompletion(index)`). `OpenCompletionOptions` is gone.

A transaction's effects apply in its order, as CodeMirror's: `sequence(closeCompletion, openCompletion)` opens the list, and two submenu effects nest. A `validFor` regular expression is anchored at each end it leaves open, as CodeMirror's `ensureAnchor`: `/^\w*/` now also needs the query to end there.

Breaking: Enter or Tab pressed before any list shows is the text's, as in CodeMirror; it is no longer held for a slow source and pressed again after.

A submenu open when the editor's sources change closes with the list, so `closeCompletionSubmenu` (Escape with `submenuKeys`) no longer answers for a submenu no list shows.

Sources are matched by identity when the editor is reconfigured, as CodeMirror's are: a source kept keeps its state, and one swapped for another, the count the same, closes the list and its submenus.

Sources are asked from the plugin state's own list, and each answer is taken by the request it answers, as CodeMirror's `RunningQuery` is: a source moved while its query is in flight (another added ahead of it) takes its answer where it now is, rather than waiting forever. With `announce: false`, no live region is put on the page.

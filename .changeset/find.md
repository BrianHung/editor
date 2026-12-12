---
"@editor-components/find": minor
---

First release. Find and replace on prosemirror-search, with case, whole-word and regular-expression options (`findOf`, `replaceMatch`, `replaceAllMatches`); prosemirror-search's `findNext` and `findPrev` are the commands. A match is brought into view inside what scrolls it, clear of its scroll padding. Headless parts in `/react`.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeFind` is now `Command` values, so write `closeFind(state, dispatch)` and bind `closeFind` in a keymap, not `closeFind()`.

Breaking: `openFind` is a `Command` value (⌘F), and `openFindWith(query)` opens find on a query (was `openFind(query?)`).

Breaking: the replacement is find's state, set with `setFindReplacement(text)` (`findOf(state).replacement`), and `replaceMatch` and `replaceAllMatches` are `Command` values that replace with it (were `replaceMatch(text)` and `replaceAllMatches(text)`). A dry run of either only answers. `useFind()`'s `setReplacement(text)` sets it, and its `replace()` and `replaceAll()` take nothing.

Breaking: `defaultFindLabels` is no longer exported. `FindLabels` takes any of its words and keeps English for the rest: `<FindLabels.Provider value={{ find: "…" }}>`, with no spread of the defaults.

⌘F with find open takes focus to the field only when it runs, not when a menu asks whether it can.

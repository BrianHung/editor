---
"@editor-components/find": minor
---

First release. Find and replace on prosemirror-search, with case, whole-word and regular-expression options (`findOf`, `replaceMatch`, `replaceAllMatches`); prosemirror-search's `findNext` and `findPrev` are the commands. A match is brought into view inside what scrolls it, clear of its scroll padding. Headless parts in `/react`.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeFind` is now `Command` values, so write `closeFind(state, dispatch)` and bind `closeFind` in a keymap, not `closeFind()`.

Breaking: `openFind` is a `Command` value (⌘F), and `openFindWith(query)` opens find on a query (was `openFind(query?)`).

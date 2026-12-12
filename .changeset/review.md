---
"@editor-components/review": minor
---

First release. Changes to review, with one model for both kinds: suggestions recorded as they are made (`defineSuggestions()`, in the suggest mode, on prosemirror-suggest-changes), and the changes between two documents, shown in place block by block (`defineReview()`, `showReview(before)`). `changesOf(state)` lists both as `Change`s (`{ id, kind, from, to, source }`); `acceptChange(id)`, `rejectChange(id)`, `acceptAllChanges`, `rejectAllChanges`, `selectChange(id)` and `goToChange(direction)` work on either, and `currentChangeOf(state)` is the one moved to. `proposeEdit(command)` records a command's edit as a suggestion in any mode, for an agent or an inline prompt. `useReview()` in `/react` steps through them.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `hideReview` is now `Command` values, so write `hideReview(state, dispatch)` and bind `hideReview` in a keymap, not `hideReview()`.

Breaking: one verb pair, accept and reject, for every change: `acceptChange("all")` and `rejectChange("all")` are `acceptAllChanges` and `rejectAllChanges`, commands of their own, and `acceptChange(id)` and `rejectChange(id)` take an id only.

An edit while a review is shown diffs again only the top-level blocks it wrote, mapping the rest through `changedMapping`, so a whole-document replace (y-prosemirror) keeps the review's decorations; suggestions are kept in a plugin field and found again only where an edit wrote; and `changesOf(state)` is worked out once per state, so `useReview` no longer walks the document twice per state.

A transaction's review effects are all read, in order, so `sequence(showReview(base), goToChange(-1))` shows the review and moves to its last change.

Breaking: `selectChange(id)` selects a change by id, and `goToChange(direction)` the next (`1`) or previous (`-1`), as prosemirror-tables' `goToNextCell(direction)`; `selectChange` no longer takes a direction. Inside, the plugin's steps have exact names (`reviewAfter`, `applyTransaction`, `diffChangeById`, `changeById`).

`acceptChange`, `rejectChange`, `acceptAllChanges` and `rejectAllChanges` on a suggestion answer a dry run from the suggestions the plugin found, building no transaction: prosemirror-suggest-changes' commands make their change to answer, so they run only to dispatch.

Breaking: `reviewBaseOf` is no longer exported; `useReview()` says whether a review is shown.

`acceptChange(id)` on a reviewed block, asked without `dispatch`, only answers: it builds the new base only when it runs.

A removed block's widget is keyed by its change and the base's block, so accepting one removed block no longer leaves the others showing the text of the block their index named before.

`rejectAllChanges` and `acceptAllChanges` answer a dry run as they run: each source's command runs where it applies, the review's on the state the suggestions' leaves, so rejecting every suggestion that leaves the review nothing to reject no longer fails after the dry run said it would apply.

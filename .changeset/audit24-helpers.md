---
"@editor-components/core": minor
"@editor-components/react": minor
---

`isComposingKey` gives one answer per event, whoever asks: `watchCompositions` marks Safari's committing key before any handler runs. Core adds `mapPos`, `mapPosOrNull`, `skipHistory`, `skipsHistory` and `copyMeta` (`/binding`) for forms packages wrote by hand; React adds `fieldKeyDown`, the keydown handler of a text field outside the editor's text, and replays an untracked undo, redo or Enter through the named commands.

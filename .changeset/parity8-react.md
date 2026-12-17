---
"@editor-components/react": patch
---

Text a script writes right after a typed key, or beside a widget, is no longer lost; a scripted Enter in a code block starts a line; and a burst of scripted edits no longer throws `IndexSizeError`. Edits the browser makes without `beforeinput` are read without writing the old selection back, only this task's mutations are taken, and an edit the read can't see is applied as its `inputType` says.

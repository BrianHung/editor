---
"@editor-components/composer": minor
---

First release. A message box from parts: `defineComposer` and headless `Composer.Root`, `.Content`, `.Header`, `.Footer`, `.Start`, `.End`, `.Send` and `.Cancel`, with `useComposer()`. It has a pending send while `onSend`'s promise settles, an edit mode, and an attachment tray (`attachments: { upload }`, `Composer.Attachments` and `Composer.Attachment` with their parts) whose upload progress redraws only its bar. Which key does what is composed from small extensions: `sendOnEnter()`, `sendOnModEnter()`, `newLineOnShiftEnter()`, `newLineOnEnter()`, `cancelOnEscape()`, `editLastOnArrowUp()` and `continueListOnSend()`; with none, Enter sends and Shift+Enter starts a line. `menuAnchor` sets what the `/`, `@` and `:` menus open against, and `openSlashMenu()`, `openMentionMenu()` and `openEmojiMenu()` open them from a button.

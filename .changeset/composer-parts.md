---
"@editor-components/composer": minor
"@editor-components/react": patch
---

A message box from parts. `@editor-components/composer` has `defineComposer` (the key that sends, Enter or ⌘Enter; a pending send while `onSend`'s promise settles; an edit mode whose Escape cancels; files pasted or dropped) and headless `Composer.Root`, `.Content`, `.Header`, `.Footer`, `.Start`, `.End`, `.Send` and `.Cancel`, with `useComposer()`. The root carries `data-empty`, `data-multiline`, `data-focused`, `data-disabled`, `data-editing` and `data-pending`. `openSlashMenu()`, `openMentionMenu()` and `openEmojiMenu()` open a menu from a button. The registry's `message-composer` is now composed from the parts (`<MessageComposer onSend>` with `MessageComposer.Content`, `.Send` and controls of your own inside), and `comment-composer` is new. Tokens `--editor-composer-footer-padding` and `--editor-send-icon-size`.

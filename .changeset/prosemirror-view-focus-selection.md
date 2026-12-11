---
"@editor-components/core": minor
---

Every package needs prosemirror-view `^1.44.3`, prosemirror-model `^1.25.13` and, where it uses it, `@handlewithcare/react-prosemirror` `^3.4.1`, which pins prosemirror-view at exactly 1.44.3. Before prosemirror-view 1.42.9 the view wrote its own selection back 20ms after it took focus whenever the browser's differed, so a key that moved the selection in that time, such as Shift+ArrowLeft right after Escape from a toolbar on a busy page, did nothing. An app pins prosemirror-view 1.44.3, prosemirror-model 1.25.13, prosemirror-state 1.4.4 and `@handlewithcare/react-prosemirror` 3.4.1 so the tree holds one copy of each.

Behaviour that changes with prosemirror-view 1.43 and 1.44: the view, not the browser, handles mouse selection; a transaction dispatched after the user moves the selection but before `selectionchange` no longer puts the old selection back; a composition the browser never ends is ended; Internet Explorer is no longer supported.

Answering those: a page holds still while the mouse button is down until the pointer drags, so a click near the bottom no longer scrolls the page under the pointer; a closed equation's rendering inherits its uneditability, so ⌘→ just before an inline equation no longer puts the cursor inside it; and a press the browser counts as a first click is a single click, so a press soon after a double click, with a click outside the editor between, no longer selects the whole paragraph. The block handle no longer flushes the view's pending DOM selection, and the table no longer sets the cursor on a click over selected cells itself: the view does both.

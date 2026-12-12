---
"@editor-components/toolbar": minor
---

First release. Headless toolbars whose buttons run commands and show what's on, and a toolbar over the selected text: `defineBubbleMenu()` with the named command `focusToolbar` (Alt+F10, rebound with `focusToolbar.bind(keys)` and named on the editable as `aria-keyshortcuts`), `bubbleMenuOf`, and `dismissBubbleMenu`.

Breaking: `focusBubbleMenu` is no longer exported; run the named command `focusToolbar` instead.

Breaking: `BubbleMenuState.focusRequests` is gone. `focusToolbar` asks for focus with the event `toolbarFocusRequested`, which `useBubbleMenu` hears; a toolbar of your own listens with `useEffectListener(toolbarFocusRequested, …)`.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `dismissBubbleMenu` is now `Command` values, so write `dismissBubbleMenu(state, dispatch)` and bind `dismissBubbleMenu` in a keymap, not `dismissBubbleMenu()`.

Breaking: `Toolbar.Button` asks its command only without `dispatch`, as prosemirror-menu does, and no longer runs it into a transaction to judge it in a mode that can't edit (`"comment"`, `"view"`). There a button is disabled unless it says its command leaves the document alone: `<Toolbar.Button command={addComment(id)} keepsDocument>`. A command that throws is no longer caught.

Breaking: `BubbleMenuState.dismissed` is a `SelectionBookmark`, mapped through every edit, so another peer's edit above a dismissed selection no longer brings the toolbar back.

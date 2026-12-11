---
"@editor-components/toolbar": minor
---

First release. Headless toolbars whose buttons run commands and show what's on, and a toolbar over the selected text: `defineBubbleMenu()` with the named command `focusToolbar` (Alt+F10, rebound with `focusToolbar.bind(keys)` and named on the editable as `aria-keyshortcuts`), `bubbleMenuOf`, and `dismissBubbleMenu()`.

Breaking: `focusBubbleMenu` is no longer exported; run the named command `focusToolbar` instead.

Breaking: `BubbleMenuState.focusRequests` is gone. `focusToolbar` asks for focus with the event `toolbarFocusRequested`, which `useBubbleMenu` hears; a toolbar of your own listens with `useEffectListener(toolbarFocusRequested, …)`.

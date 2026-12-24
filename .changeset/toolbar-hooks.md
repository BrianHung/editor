---
"@editor-components/core": minor
"@editor-components/extensions": minor
"@editor-components/toolbar": minor
---

Menu items are data, in prosemirror-menu's words: core's `MenuItem` has `run`, `select`, `enable` and `active`, and `markItem`, `blockTypeItem`, `wrapItem` and `commandItem` make one; `menuItemState(state, item)` reads it with no framework. Each mark extension has its item (`bold.item`), and `blockItemsOf(state)` gives the block types the `/` menu and "Turn into" offer as items.

The toolbar over the selection is editor state: `BubbleMenuState` keeps focus, a pointer press and why it last changed (`source`), `bubbleMenuShows(state)` says whether it shows, and `bubbleMenu.open` brings back one put away. `useCommandState`, `useMenuItems` and `useToolbar` build a toolbar of your own from plain buttons. `Toolbar.Root`, `.Group`, `.Button` and `.Separator` are drawn from those hooks instead of Base UI's `Toolbar`, take an `orientation`, and set `data-orientation`; `@base-ui/react` is no longer a peer.

---
"@editor-components/block-handle": minor
---

First release. A handle beside the block under the pointer: drag it to move the block, or open the block's menu (`defineBlockHandle()`, the named command `openBlockMenu`), with headless parts in `/react`.

Breaking (API freeze, see `docs/api-freeze.md`): `openBlockMenu` (at the pointer) is `openBlockMenuAtPointer`, and the named command `showBlockMenu` is `openBlockMenu`; `Add` and `Drag` take `render` through the shared `Part`, a function as well as an element.

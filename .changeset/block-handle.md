---
"@editor-components/block-handle": minor
---

First release. A handle beside the block under the pointer: drag it to move the block, or open the block's menu. `defineBlockHandle({ menuKey })` owns its state and keys; `blockHandleOf(state)` reads it, and `/react` gives the parts through `popupProps` and `partProps`. The handle follows its block through another peer's edit, and shows only on a device that can hover.

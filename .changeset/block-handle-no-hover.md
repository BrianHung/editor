---
"@editor-components/block-handle": patch
---

The handle doesn't follow the pointer on a device that can't hover (`(hover: hover)` doesn't match), as on a phone, where the mouse events a tap fires would otherwise show it beside the block.

---
"@editor-components/link-popover": patch
---

`useLinkPopover().open` is false while a toolbar holds the link's field (`linkEditorHost.of("toolbar")`), so any popover built on the hook steps aside, not only the registry's. `LinkEditorHost` names the hosts.

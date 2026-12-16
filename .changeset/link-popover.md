---
"@editor-components/link-popover": minor
---

First release. Links' UI: `defineLinkPopover` and the named command `editLink` (⌘K), with `LinkPopover` parts in `/react` to open, copy, edit or remove a link, and `useLinkPreview`.

Breaking (API freeze, see `docs/api-freeze.md`): the parts take `render`.

`useLinkPreview` takes in the selection's link or mention as it renders, not an effect later.

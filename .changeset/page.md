---
"@editor-components/page": minor
---

First release. A page layout: page settings on the `doc` node, a title as its first node, and for React a header with its cover and icon. Markdown rules in `/markdown`.

Breaking (API freeze, see `docs/api-freeze.md`): `PAGE_FONTS` is `pageFonts`; `isImageIcon` moved to `/react`, beside the header that draws icons; `PageHeader.Root`, `Cover` and `Icon` take `render`.

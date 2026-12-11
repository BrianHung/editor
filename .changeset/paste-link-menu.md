---
"@editor-components/extensions": minor
"@editor-components/mentions": minor
"@editor-components/embed": minor
"@editor-components/react": minor
---

A web address pasted over no selection offers Notion's menu: Mention, URL, Bookmark and Embed. `pasteLinkChoices` in `@editor-components/extensions/link` is what the menu offers, `pastedLinkOf`, `pasteLinkChoicesOf` and `pasteLinkAs(kind)` read and pick from it, and the registry's `paste-menu` shows it. `defineMentions({ resolveLink })` adds Mention: a `kind: "link"` mention showing the address's host until `resolveLink(url, signal)` gives the page's title and icon, and the address if it fails. `defineEmbed()` adds Bookmark and Embed through the same menu; its own `pastedLinkOf`, `pasteChoicesOf` and `usePastedLink` are gone, and `pasteAs(kind, link)` takes the link, and the `paste-menu` replaces Embed Controls' Paste as menu.

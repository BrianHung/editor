---
"@editor-components/embed": patch
"@editor-components/react": patch
---

An embed's frame no longer shows the browser's white in a dark editor until its page paints: content.css draws a provider's frame in `color-scheme: light`, so its page's canvas stays clear over the frame's background, now `--editor-embed-background` (to `--editor-media-background`). The generic provider's frame does so only while it loads, so a page with no background of its own keeps the white under its text. A bookmark is `data-loading` only while `fetchBookmark` looks it up (`isBookmarkPending(state, url)`); one it found nothing for, or never asked about, shows its host in the text's color. `--editor-bookmark-loading-foreground` (to `--editor-muted`) is its title while it loads.

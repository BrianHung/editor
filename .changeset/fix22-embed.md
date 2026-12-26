---
"@editor-components/embed": patch
---

A frame drawn where the page's origin isn't known (on a server) never gets `allow-same-origin` beside `allow-scripts`; the client draws it again once it knows.

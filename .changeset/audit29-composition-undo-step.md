---
"@editor-components/review": patch
---

In the suggest mode, what an IME composes is an undo step of its own, apart from the typing before and after it. Its record takes back what was composed over whatever a peer did meanwhile, and an undo maps that back exactly only within one step: merged with the edits around it, undoing the composition could delete a peer's text typed beside it.

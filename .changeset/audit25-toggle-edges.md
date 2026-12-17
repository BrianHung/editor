---
"@editor-components/extensions": patch
---

Backspace and Delete at a toggle's edge join the two lines that meet there and nothing else. Delete at the end of an open toggle's last line used to pull the blocks after it inside and join it with the next toggle, whose first line became a line of this one's body; now the next line joins the last one, and Delete before a toggle selects it.

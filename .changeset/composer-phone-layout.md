---
"@editor-components/composer": patch
---

A phone layout without a check in script: on a phone, the ChatGPT and Claude demos move the model control and extra actions out of the box's row, ChatGPT's efforts into its `+` menu and Claude's model into the row beside send with Dictate in its `+` menu. The box's controls sit in `Composer.Start` and `Composer.End` and move by container queries on the box's width; what moves into a menu is drawn there too, shown by a media query, since the menu is in a portal outside the box. ChatGPT's `/` Model is offered at every width.

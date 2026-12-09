---
"@editor-components/react": minor
---

The site's measured styles ship with the package: `@editor-components/react/styles/notion.css`, `linear.css`, `slack.css`, `claude.css` and `chatgpt.css`, each under its `.style-<name>` class. Notion's dark table rules are #383836, as measured.

`content.css` reads tokens for what it wrote as fixed values, each defaulting to what it drew: to-dos' `--editor-checklist-size`, `-border-width`, `-border`, `-radius`, `-gap`, `-check-size`, `-check-display` (none draws no tick) and `-check-image`; line blocks' `--editor-block-padding-block` and `-inline`; `--editor-heading-letter-spacing`; the toggle arrow's `--editor-toggle-offset-y`; `--editor-code-white-space` for code that isn't set to wrap; `--editor-link-underline-offset` and `--editor-link-underline`; and the divider's `--editor-divider`. A placeholder fades by `--editor-placeholder`, a color, alone.

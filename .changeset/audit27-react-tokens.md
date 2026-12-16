---
"@editor-components/react": minor
---

The token manifest documents each token on its own: `TokenSpec.doc`, and `TokenGroup.heading` (was `doc`) only names the group. Tokens sit with the part they style (`--editor-link` under links, `--editor-border` and `--editor-radius` under borders and corners), and tokens.css writes each unset token's fallback from the data. No token's name, default or fallback changed.

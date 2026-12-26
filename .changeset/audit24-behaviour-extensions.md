---
"@editor-components/code-block": minor
"@editor-components/extensions": minor
"@editor-components/math": minor
"@editor-components/mentions": minor
---

Ways out of a code block are extensions beside `defineCodeBlock()`, as the composer's key behaviours are: `leaveCodeOnTripleEnter()`, `leaveCodeOnArrowDown()` and `leaveCodeOnClosingFence()` replace the `leaveOnTripleEnter`, `leaveOnArrowDown` and `leaveOnClosingFence` options. `defineTypography({ rules })` takes a list of named groups (`TypographyRule`, `defaultTypographyRules`) in place of a boolean per group. Notion's paste reads each kind of block and inline placeholder through the `pastedBlockParsers` and `pastedInlineParsers` facets, which checklists, flat lists, toggle lists, callouts, code blocks, math and mentions fill, so a package's own node can take part.

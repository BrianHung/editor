---
"@editor-components/react": patch
"@editor-components/extensions": patch
---

New token `--editor-toggle-body-offset`: how much further an open toggle's body starts from its summary than their padding sets (0px). The Notion style sets -1px, so the first line inside sits 34px under the summary's top, as Notion's does, while the lines inside stay 40px apart.

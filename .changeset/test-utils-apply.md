---
"@editor-components/test-utils": minor
---

`apply(extension, doc, command, result)` runs a command on a tagged document and checks the document and selection it makes, or that it fails, as prosemirror-commands' tests do; its dry run must agree. Breaking: `dryRunsThatApply` and `commandsIn` are gone; the repo's `test/dry-runs.test.ts` holds every command to its dry run.

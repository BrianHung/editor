# @editor-components/core

## 1.0.0-alpha.1

### Minor Changes

- afc069f: Breaking since `1.0.0-alpha.0`: core is rebuilt around facets, named commands and one API convention (`docs/api-conventions.md`). New: `defineFacet` and the built-in facets, compartments and typed effects, `transactionListeners`, named commands (`defineCommand`, `command.bind(keys)`), modes (`defineMode({ mode })`: `edit`, `suggest`, `comment`, `view`), collaboration helpers (`changedMapping`, `isRemoteTransaction`), and `createState(extension, { schema })`. Commands that take no arguments are the command itself. Removed: `defineNodeView`, `flatten`, `isMarkActive`, `isBlockActive`, `canEditIn` and the file paste/drop facets.

# The rename pass

The names in [docs/naming.md](../../docs/naming.md) (rubric C5, and C2's nouns), applied by a script
rather than by hand, so that it runs against whatever `v3` looks like once the branches in flight
(`v3-marijn`, `v3-shadcn`) have landed.

| File | What |
|---|---|
| `gen-map.ts` | Reads naming.md's rename table and the facet paragraph after it; writes `map.json`. |
| `map.json` | 174 names: the table's 157 `define*` rows, 15 facets named for one input, and `defineBlockMarks` and `defineDispatchFilter`, which v3-marijn adds. Plus one method: a named command's `bind` is `keys` (R10). |
| `apply.ts` | The codemod. TypeScript's compiler API; no new dependency. |
| `follow-ups.ts` | Regenerates what the rename changes: each package's API snapshot and the registry's built items. |

## Running it

```sh
git switch -c v3-rename origin/v3          # once v3-marijn and v3-shadcn are in
git checkout origin/v3-rename-prep -- scripts/rename
npm ci
node scripts/rename/gen-map.ts             # only if naming.md changed since map.json
node scripts/rename/apply.ts --check       # what it would do; writes nothing
node scripts/rename/apply.ts               # rename; prints what is left
node scripts/rename/follow-ups.ts          # API snapshots, public/r
npm run build && npm run check && npm run typecheck
npm run verify                             # the full gate, e2e included
```

Running `apply.ts` again changes nothing. After you finish a leftover by hand (add `heading.markdown`,
fold `text` into `doc()`), run it again: it takes the entries that now apply and rewrites their
call sites.

## What it does

- **Finds references by symbol.** It builds a program per tsconfig, and renames an identifier only when
  it resolves to the repo's top-level export of that name: imports, re-exports, namespace members
  (`ns.defineBold`) and the declaration itself. A local `blockTypes` or prosemirror-history's `history`
  isn't one.
- **Applies an entry only when its target exists.** Each `map.json` entry has a kind:
  - `rename`: `defineBold` becomes `bold`.
  - `facetOf`: `defineKeymap(keys)` becomes `keymap.of(keys)`, when an exported `keymap` facet's
    `of` takes what the helper took and every import of the helper can reach it.
  - `define`: `defineFacet(spec)` becomes `Facet.define(spec)`, when an exported `Facet` value has a
    static `define`. A helper whose every reference was rewritten is deleted, with its re-exports and
    any import only it used.
  - `member`: `defineHeadingMarkdown()` becomes `heading.markdown()`, once `heading` has the member.
  - `remove`: `defineText()` calls and imports go, once `defineText` is no longer exported.
  - `split`: folds into several features (`defineMediaMarkdown`); always done by hand.
  - `facetsMember`: `facets.keymaps` becomes `keymap`, while a `facets` object exists.

  A rename onto a name that already names another export in the same package is skipped and
  reported, unless that export is a facet the helper feeds: then the helper becomes its `of`.
- **Renames what a new name would shadow.** A local in the same scope as a rewritten reference is
  renamed: an import from ProseMirror becomes `pmHistory`, a local holding the extension
  `bubbleMenuExtension`, a node `tableNode`. Then a name from naming.md R20's table (`link` becomes
  `href`, `list` becomes `items`), an option `historyOption`, and otherwise a `…Value` name.
- **Renames named commands' `.bind(keys)` to `.keys(keys)`**, the interface member and its
  implementation included, when `NamedCommand` still has `bind`.
- **Renames the names in text**: comments, strings and JSX text in the sources; Markdown under
  `docs/`, the site's pages and every README (code and prose; `import { … }` lists read as the
  imported name, elsewhere as the call: `keymap.of`); CSS comments, the registry's descriptions and
  the checks' JSON allowlists. Not `naming.md` and `rubric.md`, which quote the old names on purpose,
  changelogs, changesets, test fixtures or `apps/demo/public/r` (`follow-ups.ts` rebuilds it). A
  string that is exactly an old name, in code, is code comparing names: it is reported, not changed.
- **Formats what it changed** with Biome.

## Dry runs

| Base | Names applied | Files | After `follow-ups.ts` |
|---|---|---|---|
| `origin/v3` at c323e117 | 105 of 174, 2,785 references | 692 | `build`, `check` and `typecheck` pass |
| `origin/v3-marijn` at 5b6f26ca | 113 of 174, 3,401 references | 727 | `build`, `check` and `typecheck` pass |

On v3 the facet helpers wait for v3-marijn's exported facets and `Facet`, `Effect` and `Compartment`
classes; on v3-marijn they apply (`keymap.of`, `plugins.of`, `nodeViews.of`, `nodeAttr.of`,
`inputRule.of`, `markdownRules.of`, `Facet.define`, `Effect.define`, `Compartment.define`). The e2e
suite wasn't run: the final application runs `npm run verify`.

## What is left by hand

These are what `apply.ts` reports on v3 and on v3-marijn.

1. **Companion folds (R16): 37 members and 2 splits.** `heading` needs a `markdown` member (and
   `codeBlock` a `views` member from `/react`) before the call sites can move. The Markdown rules import
   `@editor-components/markdown`, which loads markdown-it, so the `markdownRules` facet and its writer
   helpers first move to an entry without it, as R16 says. Then add the members and run `apply.ts`
   again. `defineMediaMarkdown` (into `image`, `video`, `file`) and `definePageMarkdown` (into
   `pageAttrs`, `pageTitle`) split by hand.
2. **`defineText` into `doc()`, and `defineExtensionsMarkdown` removed.** Make `doc()` bring the text
   node and delete both exports; `apply.ts` then removes their calls and imports.
3. **`basicSetup()` still takes options (R18).** 54 calls pass some (`{ lists: "flat" }` in most tests),
   and `BasicExtensionOptions` keeps its name. Taking them away is a design change, not a rename.
4. **Facet helpers whose facet takes something else.** On v3-marijn, `nodeSpecs`, `markSpecs`,
   `nodeComponents` and `markComponents` take one `{ name, spec }` per input, where naming.md's R12 has
   them take a record (`nodeSpecs.of({ heading: spec })`), so `defineNodes`, `defineMarks`,
   `defineNodeComponents` and `defineMarkComponents` stay until one of the two changes.
   `filePasteHandlers` and `fileDropHandlers` are private consts in `extensions/src/files`: export
   them as `filePasteHandler` and `fileDropHandler`, and `apply.ts` turns their helpers into `.of`.
5. **`Command.define` (R9).** Neither branch has a `Command` value; `defineCommand` stays.
6. **Code that compares names as strings.** `scripts/check-per-view.mjs` finds plugins by
   `"definePlugin"`, and `apps/site/src/docs/api.ts` special-cases `"defineKeymap"`, `"definePlugin"`,
   `"defineInputRule"` and `"defineNodeAttr"`: teach both `plugins.of(…)` and the facets.
   `emojiCompletionsEnabled`'s facet keeps its debugging name `"definedEmojiCompletions"`.
7. **Review the renamed locals** the report lists (69 on v3): the names are mechanical
   (`tableValue` in table tests, `docValue`).

## naming.md entries to revisit

- `defineCollaborationCursors` → `collaborationCursors()`: `collaborationCursors` is already exported
  by `packages/collaboration/src/plugin.ts`, with other options.
- `defineEmojiCompletions` → `emojiCompletions()`: `emojiCompletions` is already the
  `CompletionSource` maker in `packages/emoji/src/completions.ts`.
- `defineUploadPresence` → `uploadPresence()`: `uploadPresence` is already the facet in
  `packages/media/src/presence.ts`. By R12 it is `uploadPresence.of(presence)`, with the facet
  exported, as `fileDropHandler.of`. `apply.ts` does that on its own once the facet is exported.
- `defineNodes`, `defineMarks`, `defineNodeComponents`, `defineMarkComponents`: R12's record inputs
  don't match v3-marijn's one-entry facets (item 4 above).
- `defineCommand` → `Command.define()` assumes R9's `Command` value, which nothing has yet.

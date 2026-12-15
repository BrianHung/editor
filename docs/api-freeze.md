# API freeze

Every rename and removal made before the API freeze, with its reason. There are no deprecation
aliases: the packages are unreleased, so each name changed outright, with every call site, registry
item, docs page and sample. The `test/__snapshots__/api.d.ts.snap` diffs show each package's
surface before and after. Names that the audit questioned but that stay are listed last, with the
reason they stay.

| Package | Before | After | Reason |
|---|---|---|---|
| core | `remote` | `remoteEffect` | Every effect type is named `…Effect`; `remote` alone read as a boolean. |
| core | `foundPositions` | `positionFinders` | A facet is named for the values it collects. |
| core | `remotePositionFinder(tr, state)` | `positionFinderOf(tr, state)` | A facet's reader is `<thing>Of`, and it isn't only for remote edits. |
| core | `textLines(schema, text)` | `textSlice(schema, text)` | Named for what it returns, a `Slice`. |
| core/binding | `logTransactions` | `recordTransactions` | It records what a view applied for the listeners; it logs nothing. |
| react | (none) | `Part`, `PartProps`, `PartTag`, `RenderProp` | One way for every headless part to take Base UI's `render`, an element or a function. |
| autocomplete | `Option` | `CompletionOption` | `Option` shadows the DOM's `Option` and says nothing of what it holds. |
| autocomplete | `match`, `Match`, `MatchRanges` | `matchLabel`, `LabelMatch`, `LabelMatchRanges` | Named for what is matched, a completion's label. |
| autocomplete | `completionOptionId` | `#internal` | Only the package's own parts read it. |
| block-handle | `openBlockMenu` (at the pointer) | `openBlockMenuAtPointer` | Frees the plain name for the command; says where the menu opens. |
| block-handle | `showBlockMenu` | `openBlockMenu` | Menus open and close; `show` was the only `show` of a menu. |
| block-handle | `render?: ReactElement` | `render?: RenderProp<"button">` | The shared `Part`: the function form too, and both refs and handlers kept. |
| block-ids | `generate` option | `generateId` | Says what it generates. |
| block-ids | `BLOCK_ID` | removed | The attribute is `id`; a constant for a fixed name is noise. |
| code-block | `leaveCodeOnBlankLines` | `leaveCodeAfterBlankLines` | Names when it applies, after the lines are typed. |
| code-block | `leaveCodeOnFence` | `leaveCodeAfterFence` | Same pattern. |
| code-block | `leaveCodeDown` | `leaveCodeBelow` | Says where the cursor goes, not a key. |
| code-block | `CODE_LANGUAGES` | `codeLanguages` | Exported values are camelCase. |
| code-block/react | `Header`, `Preview` options | `header`, `preview` | Options are camelCase, even when they take a component. |
| code-highlights | `pierreLanguage` | `loadLanguage` | Names behaviour, not the grammar source's product. |
| columns | `columnWidthsOf`, `MIN_COLUMN_WIDTH` | `#internal` | Only the package's own resize hook reads them. |
| composer | `Message` (type) | `SentMessage` | Clashed with `@editor-components/message`'s `Message`; it is what `onSend` gets. |
| embed | `pasteAs`, `PasteAs` | removed | `pasteLinkAs("embed" \| "bookmark")` in `extensions/link` is the one command. |
| embed | `EmbedPaste` (type) | not exported | Only the `paste` option's own type; inferred where it is used. |
| embed | `parseEmbedURL`, `resolveEmbed`, `ResolvedEmbed` | `#internal` | The view and the Markdown rules resolve through the providers given to `defineEmbed`. |
| extensions/history | re-exported `undo`, `redo` | removed | They are core's; one import path for each name. |
| extensions/block-types | `titled` (`@internal`) | `hasTitle(wrapper)` | Columns use it across packages, so it is API, named as a predicate. |
| math | `makeInlineMath` | `insertMathInline` | Commands are verb-first like the other inserts; the block type's raw command is internal. |
| mentions | `mentionLabel`, `mentionText` | `#internal` | Only the view and the Markdown rules read them. |
| mermaid | `DIAGRAM_ZOOM` | `diagramZoom` | Exported values are camelCase. |
| mermaid/react | `MermaidPreview`'s `label` | `aria-label` | An accessible name is `aria-label`, never a `label` prop. |
| page | `PAGE_FONTS` | `pageFonts` | Exported values are camelCase. |
| page | `isImageIcon` (root) | `isImageIcon` (`/react`) | Drawing icons is the header's; the root entry stays plain data. |
| review | `undoAccept`, `redoAccept` | `undoAcceptChange`, `redoAcceptChange` | Match `acceptChange`; `undoAccept` read as undoing a dialog. |
| review | `diffBlocks`, `ReviewChange`, `ReviewRange`, `TextChange` | `#internal` | `showReview(before)` and `changesOf` are the API; the diff is how they work. |
| table | `tablePreviewWidget`, `TablePreviewWidget` | `#internal` | A facet between the root entry and the package's own `/react`. |
| toolbar | `dismissBubbleMenu` | `closeBubbleMenu` | Menus open and close. |
| headless parts | `ComponentPropsWithoutRef<…>` | `PartProps<…>`, with `render` | Composer, attachments, toolbar, autocomplete, find, link popover, message, math editor, page header, table controls, media block parts and code-block buttons all take Base UI's `render`. |
| registry | `MENTION_SECTIONS`, `PAGE_COVERS`, `TURN_INTO_ORDER`, `LIST_TYPES`, `SLASH_ORDER`, `SLASH_GROUPS`, `AI_EDITS` | `mentionSections`, `pageCovers`, `turnIntoOrder`, `listTypes`, `slashOrder`, `slashGroups`, `aiEdits` | Exported values are camelCase. |
| registry | `MentionMenu`'s `people`, `group` and `entities` | `sections` | One list of sections, each with its items or search; the three props were sections spelled another way. |
| registry | `Person`, `personMention`, `peopleCompletions`, `PeopleCompletionsOptions` | removed | A person is a `Mentionable` with `kind: "person"`. |
| registry | `CommentComposer`'s `extension`, `defaultContent` | `defineCommentComposer()` and the caller's `Editor.Root` | It sits inside an `Editor.Root` the caller owns, as `MessageComposer` does. |
| registry | `PageEditor`'s `onComment` (two shapes) | `onCommentSend` (built-in box), `onComment(view)` (your own) | One handler, one shape each, instead of a union. |
| registry | `PageEditor`'s `label` | `aria-label` | An accessible name is `aria-label`. |
| registry | `openLink` in `page-editor` | `openLink` in `link-popover` | It belongs with the popover it opens. |
| registry | `toolbarSeparator` (a class string) | `ToolbarSeparator` (a part) | A styled part, as every other toolbar piece. |
| registry | `UseAutocompleteMenu` | removed | An alias of `UseAutocomplete<C>`. |

## Kept

| Package | Name | Reason |
|---|---|---|
| core | `keptPositions` | A facet collaboration and comments add to; renaming gained nothing. |
| core | `markdownSlice` | The registry's AI edit and AI chat items build slices with it. |
| core | `isDOMElement`, `isDOMNode` | A dozen packages use them, and the conventions document them for cross-realm checks. |
| core | `leafText`, `randomId` | Used across packages (block ids, composer, media, review); small and stable. |
| math | `closeMath`, `closeMathTo(exit)` | A command with no arguments is a value, and a creator always takes one (`check-commands`). |
| composer | `configureComposer` | Its move to a compartment is a behaviour change, not a rename; deferred. |
| emoji | `configureEmojiCompletions`, `supplyEmojiStore` | Same: the compartment refactor is deferred. |
| markdown | `Token`, `StateCore`, `MarkdownSerializer`, `MarkdownSerializerState` | Type-only exports that rule authors need. |
| mentions | `dateValueOf` | The reader of a date mention, as `mentionAttrsOf` is of the others. |
| media | `isSafeMediaSrc`, `uploadAttrs` | Documented for custom media blocks. |
| mermaid | `renderMermaid` | Draws a diagram without React, for servers and exports. |
| react | `shallowEqual` | It is `useEditorState`'s `equal` argument. |
| media, react, toc, mentions, math, embed | node views, `Editor.Content` | Not `render`: ProseMirror owns their elements. |

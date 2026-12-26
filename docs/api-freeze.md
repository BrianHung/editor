# API freeze

Every rename and removal made before the API freeze, with its reason. There are no deprecation
aliases: the packages are unreleased, so each name changed outright, with every call site, registry
item, docs page and sample. The `test/__snapshots__/api.d.ts.snap` diffs show each package's
surface before and after. Names that the audit questioned but that stay are listed last, with the
reason they stay.

| Package | Before | After | Reason |
|---|---|---|---|
| core | `remote` | `remoteEffect` | Every effect type is named `…Effect`; `remote` alone read as a boolean. |
| core | `foundPositions` | `positionFinder` | A facet is named for the values it collects. |
| core | `remotePositionFinder(tr, state)` | `positionFinderOf(tr, state)` | A facet's reader is `<thing>Of`, and it isn't only for remote edits. |
| core | `textLines(schema, text)` | `textSlice(schema, text)` | Named for what it returns, a `Slice`. |
| core/binding | `logTransactions` | `recordTransactions` | It records what a view applied for the listeners; it logs nothing. |
| react | (none) | `Part`, `PartProps`, `PartTag`, `RenderProp` | One way for every headless part to take Base UI's `render`, an element or a function. |
| autocomplete | `Option` | `CompletionOption` | `Option` shadows the DOM's `Option` and says nothing of what it holds. |
| autocomplete | `match`, `Match`, `MatchRanges` | `matchLabel`, `LabelMatch`, `LabelMatchRanges` | Named for what is matched, a completion's label. |
| autocomplete | `completionOptionId` | `#internal` | Only the package's own parts read it (exported again in the third pass, below). |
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
| embed | `parseEmbedURL`, `resolveEmbed`, `ResolvedEmbed` | `#internal` | The view and the Markdown rules resolve through the providers given to `embed`. |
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
| registry | `CommentComposer`'s `extension`, `defaultContent` | `commentComposer()` and the caller's `Editor.Root` | It sits inside an `Editor.Root` the caller owns, as `MessageComposer` does. |
| registry | `PageEditor`'s `onComment` (two shapes) | `onCommentSend` (built-in box), `onComment(view)` (your own) | One handler, one shape each, instead of a union. |
| registry | `PageEditor`'s `label` | `aria-label` | An accessible name is `aria-label`. |
| registry | `openLink` in `page-editor` | `openLink` in `link-popover` | It belongs with the popover it opens. |
| registry | `toolbarSeparator` (a class string) | `ToolbarSeparator` (a part) | A styled part, as every other toolbar piece. |
| registry | `UseAutocompleteMenu` | removed | An alias of `UseAutocomplete<C>`. |

### Second pass (audit 17)

| Package | Before | After | Reason |
|---|---|---|---|
| core | `effectsOf(tr, type)`, `hasEffect(tr, type)` | `effectsIn(tr, type)` (`.length > 0` to ask) | Four readers that differed by a preposition; `effectsIn` is CodeMirror's `tr.effects`, and with a type it filters. |
| core | `resolve`, `Resolved`, `ResolveOptions` | `resolveExtension`, `ResolvedExtension`, `ResolveExtensionOptions` | `resolve` collided with `path.resolve` and `Promise.resolve` in every import list. |
| core | `isInside` | not exported | Only `toggleWrap` uses it. |
| core | `asSuggestion` | removed; review marks what it rewrites `allowDocChange` | Core's mode knew review's concept. One marker lets a change through every mode. |
| core | (none) | `compartment.swap(extension)` | A part under a `<ProseMirror>` of the app's own can't replace the state, so a compartment's facet values change in a transaction, as CodeMirror's `compartment.reconfigure` effect does. `useCompartment` swaps there. |
| react | `useCopy(duration?)` | `useCopy({ duration })` (`UseCopyOptions`) | Options are objects. |
| react | `Editor.Root`'s `extension`, `schema` | unchanged, and a dev warning when either changes | Read once, as documented; a new one made in render was ignored silently. |
| react | `PartProps<T>` = `ComponentPropsWithoutRef<T>` & `render` | `ComponentPropsWithRef<T>` & `render` | Every part forwards a ref to the element it draws, as Base UI's do. |
| find, autocomplete, link-popover, page, table, block-handle, toolbar, media, math | plain-function parts (`Find.*`, `Autocomplete.List/Group/Item/CloseItem/Label/Status`, `LinkPopover.Input/Open/Edit/Remove/Copy`, `PageHeader.Root/Cover/Icon`, `TableControls.Grip/Add/Drop/Corner`, `BlockHandle.Add/Drag`, `Toolbar.Separator`, `MediaBlock.Resize/Shield/Placeholder/Status`, `MathEditor.Input/Done/ErrorMessage`) | `forwardRef` | Under the React 18 peer a function part couldn't take a `ref` at all. |
| find | `FindRootProps`, `FindToggleProps` | `Find.RootProps`, `Find.ToggleProps` | Part prop types are exported one way, through the namespace. |
| find | `FindCloseOptions` | removed; `UseFind`'s `close(options?: { focus?: boolean })` | The options of one hook method, not a part's props. |
| block-handle | `BlockHandleAddProps`, `BlockHandleDragProps` | `BlockHandle.AddProps`, `BlockHandle.DragProps` | Namespace only. |
| page | `PageHeaderRootProps`, `PageCoverProps`, `PageIconProps` | `PageHeader.RootProps`, `PageHeader.CoverProps`, `PageHeader.IconProps` | Namespace only. |
| composer | `ComposerMenuAnchor` | `Composer.MenuAnchor` | An alias of the namespace's own type. |
| autocomplete, link-popover, table, media, toolbar | inline prop types | `Autocomplete.LabelProps`, `Autocomplete.StatusProps`, `LinkPopover.InputProps`, `LinkPopover.OpenProps`, `LinkPopover.ButtonProps`, `TableControls.GripProps`, `TableControls.AddProps`, `MediaBlock.ResizeProps`, `Toolbar.SeparatorProps` | Every part's props are named in its namespace. |
| composer | `configureComposer(config)` | the `composerConfig` facet: `composer({ editing, placeholder, streaming })`, or `compartment.swap(composerConfig.of({ … }))` in a compartment of the app's | Settings that change while the editor runs are a facet in a compartment, CodeMirror's way, not an effect into a plugin-state slot. `Composer.Root` swaps its props in, under a `<ProseMirror>` of the app's own too. |
| emoji | `supplyEmojiStore(store)`, `configureEmojiCompletions(options)` | removed: the React parts swap the store and the `:` list's options into compartments `emoji` holds; without React they are `emoji`'s and `defineEmojiCompletions`' options | Same reason. Nothing outside the package called either. |
| composer | `refuseSend(rule)` | `sendRules.of(rule)` | A rule is an input to a facet named for what it collects, as `completionSources.of` is; it is neither a `define*` nor a key behaviour. |
| composer | `ignoreKeys(keys)` | removed | One way to unbind a key (`null` in a keymap: the browser has it). A key that does nothing at all is a binding to `() => true`. |
| composer | `attachText` | not exported | Only `pasteAsAttachment` calls it. |
| emoji | `emojiStoreOf`, `searchEmoji`, `SearchEmojiOptions` | `#internal` | Only the package's own `:` list and `/react` read them. |
| emoji/react | `useEditorEmojiStore` | not exported | `useEmojiCompletions`, `useEmojiMenu` and `EmojiPicker` supply the store themselves. |
| message | `copyOf(range, root, schema, markdown?)` | `copyOf(range, { root, schema, markdown })` (`CopyOptions`) | Options are objects. It stays: the README documents it for use without React. |
| extensions/flat-list | re-exported `toggleChecked`, `isFolded`, `toggleFold` | removed (`/checklist`, `/toggle-list` only) | One import path for each name. |
| extensions | `indentList`, `outdentList` (`/flat-list`), `indentListItem`, `outdentListItem` (`/list`) | not exported; core's `indent`, `outdent` | Two names for one meaning; both list models are handlers of those named commands. |
| extensions/block-actions | `blockActions({ moveUp, moveDown, duplicate })`, `moveBlock(dir)` | `blockActions()`; named commands `moveBlockUp`, `moveBlockDown`, `duplicateBlock` | A feature's own shortcut is a named command, never a `key` option. |
| extensions/block-types | `setTextblockType(name, attrs)` | `setBlockTypeKeepingAttrs` | A letter-case from core's `setBlockType`, which keeps no attributes. |
| extensions/scroller | `scrollerOf(el, scrolling?)` | `scrollerOf(el, { overflowing })` | Options are objects, never positional booleans. |
| extensions | `defineImeSpan` (`/ime-span`) | `compositionSpan` (`/composition-span`) | Named for what it does; the audit's `defineSafariCompositionFix` names a product. |
| extensions/toggle-heading | `unsetToggleHeading` | not exported | Backspace at its start does it; it was the only `unset` verb. |
| extensions | `listKindOf`, `syncSelection`, `nestInBlockAbove` | not exported | No caller outside their entry; `selectionSync` and `blockKeys({ tabNests })` cover them. |
| table | `actOnTableLine(pos, line, action)` | `insertTableLine(pos, line, side)`, `duplicateTableLine`, `clearTableLine`, `deleteTableLine` | A command each, as `appendTableLine`, `moveTableLine` and `selectTableLine` are, not a string-switched dispatcher. |
| collaboration/automerge | `DocLike`, `PresenceLike`, `PresenceEvent` | `AutomergeDocHandle`, `AutomergePresence`, `AutomergePresenceEvent` | Generic names in the automerge entry. |
| toc | `headingPos(state, heading)` | `headingPosOf` | The reader naming rule. |
| toc | `tableOfContents` | `tableOfContentsSpec` | Every exported node spec is `<node>Spec`. |
| code-block | `codeBlock`, `codeFigure`, `codeCaption` | `codeBlockSpec`, `codeFigureSpec`, `codeCaptionSpec` | Spec naming; a bare noun read as a value or a command. |
| code-block/react | `CodeBlockLanguageButton`, `CodeBlockCopyButton`, `CodeBlockWrapButton`, `CodeBlockHeader` | `CodeBlock.LanguageButton`, `CodeBlock.CopyButton`, `CodeBlock.WrapButton`, `CodeBlock.Header` (`CodeBlock.ButtonProps`) | Parts sit in their feature's namespace. |
| code-block | ⌘⌥C, ⌘Enter, ⌘⌥M, the caption's Escape (a plain keymap) | named commands `setCodeBlock`, `exitCodeBlock`, `toggleCodeCaption`, `exitCodeCaption` | A host rebinds a feature's shortcut with `.keys()`. |
| code-block | `codeLanguageMenuOf` | `#internal` | Only its own `/react` reads it. |
| embed | `embed`, `bookmark` | `embedSpec`, `bookmarkSpec` | Spec naming; `embed` shadowed the natural local name. |
| embed | `embedAttrsOf`, `bookmarkAttrsOf` | `#internal` | No outside caller. |
| math | `mathInline`, `mathBlock` | `mathInlineSpec`, `mathBlockSpec` | Spec naming. |
| math | `MathEditing.opened` | removed; the `mathOpened` event | Events: never a counter in plugin state. |
| media | `parseAlign`, `parseSize`, `parseWidth` | `parseMediaAlign`, `parseMediaSize`, `parseMediaWidth` | Generic names in a large barrel; embed uses them. |
| media | `pasteURL` | `pasteMediaURL` | It only handles media. |
| media/react | `FileRow` | `MediaBlock.FileRow` (`MediaBlock.FileRowProps`) | Parts sit in their namespace. |
| media | `imageAttrsOf`, `videoAttrsOf`, `fileAttrsOf` | `#internal` | `mediaAttrsOf` with `MediaBlockAttrsOf<N>` types a block's attributes. |
| media | `selectedMediaOf`, `SelectedMedia`, `mediaPickerOf`, `acceptsMediaLink` | `#internal` | No outside caller. |
| mentions | `setMentionDate(pos, value)`, `changeMentionDate(pos, change)` | `setMentionDate(pos, value \| DateChange)` | One verb per meaning. |
| mentions | `mentionBeforeToText` | `unmentionBackward` | Verb first, named for what Backspace does. |
| mentions/dates | `hasDatePicker` | `#internal` | Only `useDatePicker` reads it. |
| code-highlights | (none) | `guessLanguage` option of `codeHighlights` | Added by the parity work: named for what it does, an optional function in the options object. |
| code-block | (none) | `fenceOn: "space"` | Added by the parity work: a value of the existing `fenceOn` option. |
| core | `inCode($pos)` (added by the bug fixes) | `isInCode($pos)` | A yes-or-no reader is `is<Thing>`. |
| react | (none) | `keepFocus(onMouseDown?)` | Added by the bug fixes: an `onMouseDown` that keeps focus and the selection in the text, named for what it does; parts share it rather than each keeping a copy. |
| extensions/block-actions | (none) | `isFixed(node, parent)` | Added by the bug fixes: a predicate, `is<Thing>`, for a node that is no block (a title, a table's row or cell). |
| media | `MediaBlockSpec.measure(src, document)` | `measure(src, { ownerDocument, signal })` (`MediaMeasureOptions`) | Options are objects, and a measure stops when its block or editor goes (`signal`). |
| mermaid | (none) | `renderMermaid(code, { signal })` | A render waiting its turn can be cancelled; it rejects with `signal.reason`, as `fetch` does. |
| extensions/block-types | `turnInto(command, { children: true })`'s dry run | unchanged, now in the contract | Whether its blocks leave depends on whether the command takes them in, so it answers on a transaction, as `splitBlock` does; `test/dry-runs.test.ts` lists it as answering on a transaction rather than owed. |
| core | `setMode(state, mode): EditorState` | `setMode(mode): Command` | Every other `set*` is a command; it swaps the mode compartment (`compartment.swap`), so it works under a `<ProseMirror>` of the app's own too. |
| core | `effectsIn(tr, type)` | `effectValues(tr, type)` | One name, one return type: `effectsIn(tr)` is every effect, `effectValues` one kind's values. |
| core | `compartment.swap` contract | specified and enforced | A swap survives the owner's reconfigure of other compartments, and is refused when a plugin, rule or key binding read a facet it would change (core's README, Compartments). |
| core | (none) | `isComposing(view, event)` | Added by the bug fixes: Enter, and every key a package handles, does nothing while an input method composes. |
| core | (none) | `pasteOneLine(view, slice)` | Added by the bug fixes: a caption takes pasted blocks as one line of text. |
| table/react | `UseTableControls.can(action)`, `act(action)`, `TableLineAction` | `can(command)`, `run(command)`, `TableLineCommand` | The hook brought back a string-switched dispatcher; the menu's items now run the root's typed commands (`insertTableLine`, `duplicateTableLine`, …) on its line. |
| table/react | inline props | `TableControls.RootProps` | Every part's props are named in its namespace. |
| autocomplete/react | `Group`'s `label`, `labelProps` | `Autocomplete.GroupLabel` | A sub-part spelled as props, whose ref was dropped; the label names its group. |
| autocomplete/react | inline props | `Autocomplete.RootProps` | Every part's props are named in its namespace. |
| block-handle/react | inline props | `BlockHandle.RootProps` | Same. |
| link-popover/react | inline props | `LinkPopover.RootProps` | Same. |
| code-block/react | `CodeBlock.Header` | `CodeBlockHeader` | A whole default view for `defineCodeBlockViews({ header })`, kept top-level as `MermaidPreview` is, not a part. |
| code-block/markdown | inline options | `CodeBlockMarkdownOptions` | Every `define*` takes `<Feature>Options`. |
| media/react | `MediaBlock.Caption`, `MediaBlock.FileRow` as plain functions | `forwardRef` parts with `render` (`CaptionProps`, `FileRowProps`); `FileRow` draws `[data-slot=file-row]` | Every part that draws an element forwards a ref and takes `render`. |
| media/react | inline props | `MediaBlock.FrameProps`, `MediaBlock.RootProps`, `MediaBlock.ResizeProps` | Every part's props are named in its namespace. |
| media/react | inline options | `MediaViewsOptions` | Shared by `defineImageViews`, `defineVideoViews` and `defineFileViews`. |
| embed/react | inline options | `EmbedViewsOptions` | Every `define*` takes `<Feature>Options`. |
| emoji/react | `EmojiPickerProps` | `EmojiPicker.RootProps` | Part props only in the namespace. |
| composer | `isEmpty`, `isPending`, `attachmentToText` | `isComposerEmpty`, `isSending`, `convertAttachmentToText` | Generic names in a large barrel; commands are verb-first. The hook's `isEmpty` and `isPending` fields stay: they are read off the composer. |
| collaboration | `defineCollaborationCursors` wrapping the cursors' plugin | the extension itself | It only forwarded; `setCollaborators` now dispatches nothing when no one moved. |
| autocomplete | (none) | `matchKeyword(keyword, query)` | Added by the parity work: `matchLabel`'s pair for a completion's `keywords`, matching only from a word's start. Named for what is matched, as `matchLabel` is; not a command or a reader, so no verb or `Of` rule applies. |
| demo style (ChatGPT) | (none) | `voiceWhenEmpty` | Added by the parity work to the ChatGPT style's composer, not to a package or registry item: named for its behaviour, so it is not API. |
| math/react | `UseMathEditor.close(exit?, focusText?)` | `close({ exit, focus }?: MathCloseOptions)` | Options are objects, never positional booleans; it reads as `UseFind.close({ focus })`. |
| react | `Editor.Root`'s private `root-mode` compartment | the `mode` prop runs `setMode` | A controlled prop is a client of the command that sets the same value: two writers to one compartment let a part's `setMode` shadow the prop for good. |
| table | `actOnTableLine(pos, line, action)` (`#internal`) | removed | The four commands (`insertTableLine`, `duplicateTableLine`, `clearTableLine`, `deleteTableLine`) are the only path; the string-switched dispatcher was kept for tests. |
| table/react | (none) | `TableControlsLabels` | Added after the freeze review: every package with English UI text has a `<Feature>Labels` context; the grips' names and the "+" bars'. |
| extensions/checklist | `toggleChecked: Command` | `toggleChecked: NamedCommand` (⌘Enter) | Added after the freeze review: a feature's own shortcut is a named command, so a host moves it with `.keys(keys)`; a `NamedCommand` is still a `Command`. The editable's `aria-keyshortcuts` says its keys on a to-do's line. |
| extensions/toggle-list | (none) | `toggleFoldAtCursor` (⌘Enter) | Added after the freeze review: the fold's ⌘Enter as a named command; the arrow's `aria-keyshortcuts` reads its keys (`keysOf`). |
| core | (none) | `ariaKeyShortcuts(keys)` | Keys as ProseMirror names them, written as `aria-keyshortcuts` reads them; the toolbar, the fold's arrow and to-dos say the keys `keysOf` gives. |
| core | `NamedCommand.keymap: Extension` | `keymap: Extension` | It binds keys and adds no nodes or marks, so an extension that includes it keeps its own node and mark types (`checklist`, `math`, `basicSetup`). |
| react | (none) | `CloseOptions` (`{ focus?: boolean }`) | Added after audit 20: one options type for every hook's `close`. It lives in react, not core, because only hooks close a popover and give the view focus back. |
| react | `DocRange` (not exported) | exported | `rectOf` and `rangeAnchor` take one; a caller can name the type of an argument. |
| find/react | `UseFind.close(options?: { focus?: boolean })` | `close(options?: CloseOptions)` | The shared type in place of an inline one. |
| math/react | `MathCloseOptions` with its own `focus` | `MathCloseOptions extends CloseOptions`, adding `exit` | The same `focus` as every other `close`. |
| code-block/react | `UseCodeLanguageMenu.close(focusText?)` | `close({ focus }?: CloseOptions)` | Options are objects, never positional booleans: six hooks spelled one method three ways. |
| link-popover/react | `UseLinkPopover.close(focusText?)` | `close({ focus }?: CloseOptions)` | Same. |
| media/react | `UseMediaPicker.close(focusText?)` | `close({ focus }?: CloseOptions)` | Same. |
| mentions/react | `UseDatePicker.close(focusText?)` | `close({ focus }?: CloseOptions)` | Same. |
| comments | `Comment` | `CommentRange` | `Comment` shadowed the DOM's `Comment` in any module that imported it, as `Option` did; the name says what it holds, a comment's range as the editor has it now. |
| comments/react | `CommentWithAnchor` | `CommentRangeWithAnchor` | Follows `CommentRange`. |
| code-block | `normalizeLanguage`, `languageLabel` | `normalizeCodeLanguage`, `codeLanguageLabel` | Generic names in a large barrel, as `parseAlign` (now `parseMediaAlign`) was. |
| mentions/dates | `dateMention(value)` | `dateMentionAttrs(value)` | It builds a mention's attributes, as `mediaAttrs` and `uploadAttrs` are named; `dateMention` read as a spec or a node. |
| markdown | (none) | `skipBlankLine(state)` | Added by audit 20's fixes: a tight list's item writes a fence beside a paragraph with no blank line, so the list reads back tight; prosemirror-markdown's `flushClose` is internal. |


### Third pass (audit 21)

Every command that names a block now says where it is one way (`docs/api-conventions.md`, "Where a
command's block goes"): a value acts on the selection's block, an `…At(pos, …)` creator on another,
and a setter takes `pos` optional and last. `check-commands.mjs` holds the rule.

| Package | Before | After | Reason |
|---|---|---|---|
| extensions/toggle-list | `toggleFold(pos)` | `toggleFoldAt(pos)` | A required position is first only in an `…At` creator. |
| extensions/toggle-list | `toggleFoldAtCursor` (named command) | `toggleFold` | The value acts on the selection's toggle; the plain name is the common case. |
| extensions/toggle-heading, flat-list | (none) | `isFolded`, `toggleFold`, `toggleFoldAt`, `ToggleLabels` re-exported | Both fold as a toggle list does; an editor with only one of them reads and folds from its own entry. |
| extensions/block-actions | `selectBlock(pos)` | `selectBlockAt(pos)` | Same rule. |
| extensions/block-width | `setBlockWidth(width, pos)` | `setBlockWidth(width, pos?)` | A setter's `pos` is optional and last: the selected block by default. |
| extensions/clipboard | `PlainText` (not exported) | exported | `ClipboardOptions.plainText` takes one, as `tableText` takes the exported `TableText`. |
| extensions/text-align | `TextAlignOptions.types: string[]` | `readonly string[]` | Options are read, never written. |
| columns | `setColumnWidths(widths, listPos)`, `previewColumnWidths(listPos, widths)` | `setColumnWidths(widths, pos?)`, `previewColumnWidths(widths, pos?)` | One order for the pair, the setter's: the selection's row by default. |
| embed | `convertEmbed(to, pos)` | `convertEmbed(to, pos?)` | The selected embed by default. |
| math | `openMath(pos, select?)` | `openMathAt(pos, { select }?)`, `OpenMathOptions` | A required position is first only in an `…At` creator; options are objects, never positional booleans. |
| mentions/dates | `setMentionDate(pos, value)` | `setMentionDate(value, pos?)` | The picker's mention, else the selected one, by default. |
| mentions/dates | (none) | `openDatePickerAt(pos)` | Beside `closeDatePicker`: a picker an app opens from its own control. |
| media | `setMediaAttrs(attrs, pos?, name?)` | `setMediaAttrs(attrs, { pos, name }?)`, `SetMediaAttrsOptions` | No positional optional after another. |
| collaboration | (none) | `yjsSync(fragment, options?)`, `loroSync(options)`, `automergeSync({ handle, path, adapter })` | Each binding's sync with its own remote test (`remoteTransactions`), so no app writes a predicate over a binding's private meta; Automerge's peers' changes had no way to be told apart. |
| emoji/react | `UseEmojiMenu extends UseEmojiSuggestionsReturnValue` | `UseEmojiMenu` declared here, with `EmojiMenuAnchor` | Another package's type change would otherwise break this one's API. The shape is the same, so emoji-components' menus still draw it. |
| autocomplete | `completionOptionId` (`#internal`) | exported | A list drawn its own way (emoji's menu) names its options with the ids the text's `aria-activedescendant` uses, including submenus'. |
| basic | `basicSetup(options?): Extension<…both lists…>` | overloads on `lists`, `BasicExtension<Lists>` | The type names only the nodes of the lists the editor has. |
| review | `review(): Extension`, `suggestions(): Extension` | `Extension`, `Extension<never, "insertion" \| "deletion" \| "modification">` | Return types name what the extension adds, so a union's schema types stay exact. |
| block-ids | `blockIds(): Extension` | `Extension` | Same. |
| comments | `commentsAt(): CommentRange[]` | `readonly CommentRange[]` | Every reader returns readonly. |
| composer | `stopReply: Command` | `stopReply` named command, on Escape | Escape stops a streaming reply, rebindable as every key is. |
| composer/react | `RootProps.placeholder?: string` | `string \| null` | Null shows none, over `composer`'s, as `composerConfig` takes it. |
| find/react | (none) | `UseFind.canReplace` | Replace is off where the mode can't edit, not only without matches. |
| table/react | `TableDragProps` (six handlers) | `TableDragProps extends DOMAttributes<Element>` | Open to more handlers (a keyboard move) without a break. |

### Fourth pass (audit 22)

The last two packages to freeze, code-highlights and collaboration, and the return types missed
in the third pass.

| Package | Before | After | Reason |
|---|---|---|---|
| code-highlights | `Highlights` (`Pick<typeof Pierre, …>` with `pierreLight`, `pierreDark`) | `CodeHighlighter`, an interface of the four members the plugin calls | Any rename among `@pierre/highlights`' exports would have broken this package's API, and the theme keys put a product's name in it. The module's own light and dark themes are still the default, read inside. |
| code-highlights | `options?: HighlightsOptions` (Pierre's `codeToTokens` options) | `theme?: CodeTheme \| { light, dark }` | Named for what it does. The one choice the options carried, the colors, as one theme or a light and a dark one in one `light-dark()` color; how that maps to Pierre's `themes` and `defaultColor` is the package's. |
| code-highlights | `HighlightsLanguage` | `CodeLexer` | Named for what it is, one language's lexer, not the dependency. |
| code-highlights | (none) | `CodeTheme` | The type `theme` and `cssVariablesTheme` share. |
| core | (none) | `historyTransactions`, `isHistoryTransaction(tr, state)` | Beside `remoteTransactions` and `isRemoteTransaction`: an undo or redo by any history the editor has. `history` adds prosemirror-history's, each binding its own undo manager's. The packages that record edits (comments, the suggest mode, review, the character limit, math) read it rather than prosemirror-history's. |
| collaboration | `isRemoteTransaction` true for Yjs's and Loro's own undo | false, and `isHistoryTransaction` true | A behavioural contract, settled before the freeze. y-prosemirror (`isUndoRedoOperation`) and loro-prosemirror (an event `by: "local"`, `origin: "undo"`) both class a binding's undo as local; it takes back this editor's own edit, so comments report the anchors it puts back and the suggest mode takes back its suggestion. Automerge has no undo manager: its undo is the editor's history. |
| collaboration | `automergeSync`'s remote test: everything dispatched while a peer's change is applied | the change itself (`remoteEffect`) | What a plugin view dispatches in answer to a peer's change is this editor's own. |
| collaboration, autocomplete, composer, code-highlights | `yjsSync`, `yjsCursors`, `yjsPositions`, `loroSync`, `loroCursors`, `automergeSync`, `automergeCursors`, `collaborationCursors`, `autocompletion`, `pasteAsAttachment`, `composer`, `codeHighlights`: `Extension` | `Extension` | They add no nodes or marks; a bare `Extension` widened a union's schema names to `string`. |

### Fifth pass (audit 23): the last

Every open API question is settled here; nothing in this document is left to decide after 1.0.
Audit 22's A1 (code-highlights' third-party types), A3 (bare `Extension` returns) and A5
(upstream-owned types and tokens) close with it. What a version promises, upstream majors and the
styling surface included, is in `docs/releasing.md` ("What a version promises").

| Package | Before | After | Reason |
|---|---|---|---|
| media | `setMediaLink(url, attrs?, pos?)` | `setMediaLink(url, { attrs, pos }?)`, `SetMediaLinkOptions` | No positional optional after another, as `setMediaAttrs(attrs, { pos, name })`. `check-commands.mjs` now fails on any creator with two optional parameters in a row. |
| code-highlights | `CodeHighlighter`'s members, `CodeLexer` and `CodeTheme` as `@pierre/highlights@0.6` types | the package's own: `CodeHighlighter` (`LiveTokenizer`, `codeToTokens`, `isSupportedLanguage`, `isRegisteredLanguage`), `CodeLexer` (`name`, `aliases`, `wasm`), `CodeTheme` (`name`, `appearance`, `style`, `cssVariables`) | A 0.x peer's next minor would otherwise be a breaking change here. The module, its languages and themes are assignable to them as they are; `tsc` on this package, not apps, is where a Pierre change shows. The package freezes at 1.0 with the rest. |
| composer | `sendOnEnter`, `sendOnModEnter`, `newLineOnShiftEnter`, `newLineOnEnter`, `cancelOnEscape`, `recallOnArrows`, `editLastOnArrowUp`, `continueListOnSend`: `() => Extension` | `() => Extension` | A bare `Extension` widened a union's node and mark names to `string`. |
| collaboration | `defineCollaborationCursors: (options?) => Extension` | `Extension` | Same. |
| mentions | `mentions(options?): Extension<string, string>` | `Extension<"mention", never>` | Same; its optional parts were spread from arrays, which lost the tuple. `check-api.mjs` now fails on any exported function in a snapshot that returns a bare `Extension` or one with `string` names. |
| react | `Root.onStateChange(state, tr)`, the dispatched transaction only | `onStateChange(state, transactions)`, the dispatched one first, then those plugins appended | As `EditorState.applyTransaction` returns them: an app reading `docChanged` or `steps` sees a block id or a trailing paragraph too. |
| core | (none) | `isComposingKey(event)` | What a text field of its own asks before it acts on Enter: `isComposing`, keyCode 229, and Safari's first key within 500ms after `compositionend`, as prosemirror-view decides for its text. `isComposing(view, event)` reads the first two beside `view.composing`. Find, the link field and the equation field use it; `docs/api-conventions.md` ("Keys") makes it the rule. |
| core | `sequence` carried each command's `addToHistory: false` onto the whole transaction | its edits are in the history unless every edit in it is out | A selection or fold step before a deletion left the deletion out of undo. Decided once for the sequence; `rebaseTransaction` still carries its one transaction's meta. |
| core | the mode guard refused an undo or redo in `"comment"` and `"view"` | `isHistoryTransaction` passes every mode; `history`'s undo and redo run only where `isEditable` | A binding's undo writes the shared document before it is dispatched, so refusing it parted the editor from every peer. Whether an undo may run is the command's to say, before it changes anything. |
| core | marks in the schema in priority order | code marks (`code: true`) last | So inline code is always innermost: HTML and Markdown write a superscript around it, never inside its backticks. |
| collaboration | a binding's undo was history whenever any `UndoManager` made it | only while this editor's own undo manager is undoing | Two editors on one `Y.Doc`: the other's undo is a peer's change here. Yjs and Loro decide it in one place (`bindingTransactions`), and each says only how its binding marks what it applies and how its undo manager says it is running. |

### Additions (parity 8)

| Package | Before | After | Reason |
|---|---|---|---|
| media/react | (none) | `MediaBlock.LoadError` (`[data-slot=media-error]`, `[data-slot=media-error-source]`), `MediaLabels.loadFailed` | An image whose source doesn't load says so in its place, naming the host, instead of the browser's broken glyph. |
| react (tokens) | (none) | `--editor-comment-underline`, `--editor-comment-underline-offset`, `--editor-comment-composer-width`, `--editor-media-error-*`, `--editor-toggle-empty-foreground` | Looks Notion draws (commented text underlined, its comment box's width, the panel of an image that didn't load, an empty toggle's faint arrow) as tokens a style sets. |
| extensions/toggle-list | (none) | `data-empty` on `[data-slot=toggle-button]` | A toggle with nothing inside, for a style to draw its arrow fainter. |
| extensions/code | `excludes: "_"` | `excludes: "code link color"` | Inline code keeps bold, italic, underline and strike, as Notion's does. |
| core | (none) | a mark's `excludes` names only marks and groups the editor has | A mark can exclude one an editor may leave out (`link`, `color`) without the schema throwing. |
| extensions | `toggleBold`, `toggleItalic`, `toggleUnderline`, `toggleStrike`, `toggleCode`, `toggleSuperscript`, `toggleSubscript`, `toggleBulletList`, `toggleOrderedList`, `toggleBlockquote` as `Command`s | named commands (`NamedCommand`), with their keys | A host moves one with `.keys(keys)`, and a tooltip or menu reads its keys with `keysOf`, so a label can never name a key the editor doesn't bind. |
| extensions | (none) | `bold({ delimiters })`, `italic({ delimiters })`, `BoldOptions`, `ItalicOptions` | What typed around text makes the mark: `*bold*` and `_italic_`, as chat apps write them, beside Markdown's `**bold**` and `*italic*`. |
| registry | (none) | `message({ inlineSyntax: "markdown" \| "chat" })` | A message box picks its typed formatting by behaviour; `"chat"` is `*bold*` and `_italic_`. |
| registry | `QuoteButton`, `CodeBlockButton`, `EquationButton`, `ClearFormattingButton`, `BlockTypeButton` `title` ("Quote ⌘⇧9"); `MarkType.keys` | `label`; `MarkType.command` | The tooltip's keys come from the command's binding (`EditorTooltip`'s `command`, `useShortcut`), never a string beside it. |
| registry | (none) | `EditorTooltip`'s `command`, `useShortcut`, `keyLabels`, `KeyNames`; `EditorMenuItem`'s `command`; `FormattingToolbar`'s `collapsible`; `ToolbarMenu`, `MarkItem`, `BlockItem`, `HighlightButton`; `BlockMenu`'s `shortcuts` and `side="top"`; `commentOnSelection` | Shortcut labels read from the keymap, a chat box's formatting folded behind `Aa`, and a toolbar's "…" menu, as parts every style composes. |
| react (tokens) | (none) | `--editor-tooltip-direction`, `--editor-tooltip-key-background`, `--editor-tooltip-key-font-weight`, `--editor-attach-radius`, `--editor-attach-background`, `--editor-attach-hover` | A tooltip with its keys under its label in chips, and the attach button's own shape, as tokens a style sets. |

### Additions (parity 9)

| Package | Before | After | Reason |
|---|---|---|---|
| link-popover | `linkPopover()` | `linkPopover({ atCursor? })`, `LinkPopoverOptions` | `atCursor: false` opens the popover only to edit (⌘K, Edit), so a page that also has `LinkPreview` shows one card for a link, the one the pointer opens, and none for a resting cursor, as Notion does. |
| link-popover/react | `useLinkPreview` opened over the popover's link | it waits while the popover is for that link | One card for a link at a time. |
| core | `isActive(mark)` true when any of the selection has it; `toggleMark` took it off a partly marked selection | true only when all of it has it; `toggleMark` adds it to all (`removeWhenPresent: false`) | Partly bold is not bold, as in Google Docs and Notion; every mark and `Toolbar.Mark` follow. |

### Additions (parity 10)

| Package | Before | After | Reason |
|---|---|---|---|
| react (tokens) | (none) | `--editor-toggle-body-offset` | How much further an open toggle's body starts from its summary than their padding sets, without changing the spacing between the lines inside (Notion's is 1px closer). |
| react | a scripted undo or redo (`execCommand`) read as an edit from the DOM | the editor's own undo or redo | The browser's undo stack only holds edits the editor put back, so replaying it raced React's drawing and threw. |
| extensions/clipboard | a pasted heading, list or quote first in the slice gave its words to the line it landed in | it starts a block of its own after the line's text; a paragraph, or part of one block, still joins the line | Pasted Markdown keeps its kinds, as Notion's paste does. |

### Additions (audit 24)

Each helper below replaces a form packages wrote out by hand; `check-helpers.mjs` refuses the
hand-written form outside core.

| Package | Before | After | Reason |
|---|---|---|---|
| core | `isComposingKey(event)` consumed Safari's committing key on the first ask | a pure function of the event; `watchCompositions(doc)` marks the committing key in the capture phase | Two handlers asking of one Enter (the app's, then the part's) got two answers, and the field took the IME's Enter. |
| react | (none) | `fieldKeyDown(user, own, pass?)`, `FieldKeyEvent` | The one keydown handler of a text field outside the editor's text: the app's handler, then the part's, never a composition's key. Find, the link popover and the math editor take keys through it. |
| react (styles) | the five looks reached into private markup (`[data-slot]`, `[data-node]`, `[data-menu]`, element and sibling selectors) and set raw properties | each look sets `--editor-*` tokens on its `.style-<id>` root only; `check-css` fails anything else. New tokens, each drawing as before while unset (tokens.css lists them): heading levels (`--editor-h1-weight`, `-line-height`, `-letter-spacing`, `-foreground`, `-gap-after`, `-box-gap`, `--editor-heading-margin-end`, `--editor-heading-foreground`), block rooms (`--editor-box-gap`, `--editor-list-gap-after-text`, `--editor-list-run-gap`, `--editor-checklist-run-gap`, `--editor-list-kind-gap`), quotes (`--editor-quote-margin-block`, `--editor-quote-bar-*`), code (`--editor-code-inline-background`, `-border`, `-shadow`, `-decoration-break`, `--editor-code-block-border`, `-margin-inline-end`, `-first-margin-start`, `--editor-code-text-line-height`, `--editor-code-scroll`, `--editor-code-header-justify`, `-bar-*`, `-line-height`, `-rest-opacity`, `--editor-code-language-padding-inline`, `--editor-code-action-hover-foreground`), lists (`--editor-list-markers: boxed-bullets`, `--editor-list-marker-offset`), to-dos (`--editor-checklist-inset`, `-cursor`, `-check-position`, `-checked-foreground`, `-checked-decoration`, `-checked-opacity`), links and text (`--editor-link-weight`, `-decoration`, `-hover-decoration`, `--editor-strong-weight`, `--editor-min-height`), mentions (`--editor-mention-margin-inline`, `--editor-page-mention-*`, `--editor-date-mention-*`, `--editor-mention-query-*`, `--editor-autocomplete-query-border`, `-margin-inline`), toggles (`--editor-toggle-h1-margin-start`…, `--editor-toggle-placeholder-padding-inline`), tables (`--editor-table-font-size`, `-line-height`, `-breakout-page-inset`), `--editor-commenting-selection-*`, `--editor-message-code-inline-*`; the `editor-small-square` counter style | A look is a set of values, so it survives a component's markup changing; anything it needs is a token every look can use. |
| registry | scoped selectors in looks | `scopedTokens`, `useMenuScope`: `--editor-<name>-menu-*` and `--editor-action-menu-*` for menus, `--editor-composer-<token>` for the message box's text, `--editor-comment-popover-<token>`; `--editor-toolbar-menu-width`, `-min-width`, `--editor-menu-key-size`, `-border`, `-radius`, `--editor-menu-swatch-size`, `--editor-menu-focus-ring`, `--editor-menu-group-label-position`, `-background`, `--editor-menu-first-group-label-padding`, `--editor-composer-multiline-min-height`, `--editor-page-icon-inset`, `--editor-page-actions-inset`, `--editor-page-action-foreground`, `-hover`, `--editor-language-search: hidden`; `data-commenting` on the text while the comment popover is open | A part sets tokens for itself by name, from the look's root, rather than the look selecting it. |
| core | (none) | `mapPos(pos, mapping)`, `mapPosOrNull` | A position that follows its node through edits, gone once the content after it is deleted; written out in nine places before. |
| core | (none) | `skipHistory(tr)`, `skipsHistory(tr)` | prosemirror-history's private `addToHistory` string, set or read by hand in 36 files. |
| core/binding | (none) | `copyMeta(from, to, skip?)` | A transaction made in place of another carries its meta; the suggest mode had a second private reader of it. |
| core | (none) | `attrsReader(specs)`, `AttrsOf`, `AttrType` | A node's or mark's attributes typed from the specs it is made with (a `validate` string names the type, a `validate` assertion function asserts it), in place of `Attrs`' `any`. It returns `node.attrs`, so it costs nothing. `check-helpers.mjs` refuses `.attrs.x` outside the readers and a listed few probes of a node of any type. |
| media, embed, mentions, columns | `mediaAttrsOf`, `imageAttrsOf`, `videoAttrsOf`, `fileAttrsOf`, `embedAttrsOf`, `bookmarkAttrsOf`, `mentionAttrsOf`, `columnWidthOf` coerced each attribute | readers from the specs; `mediaAttrs` and `uploadAttrs` are typed `as const`, with assertion validators | One way to read a node's attributes; the per-package coercers go. `mentionAttrsOf` returns `Required<MentionAttrs>`. |
| code-block, extensions, toc, block-ids | (none) | `codeBlockAttrsOf`, `headingAttrsOf`, `orderedListAttrsOf`, `flatListAttrsOf`, `checklistAttrsOf`, `calloutAttrsOf`, `linkAttrsOf`, `colorAttrsOf`, `tableOfContentsAttrsOf`, `blockIdOf` | Each node or mark type's reader, for code outside its package (the registry's block menu and page editor). |
| extensions/flat-list | `data-list-collapsed` read from pasted HTML and written to copied HTML | neither | Folding is the editor's own state, not the attribute; before launch there is no document that needs it. |
| react | untracked undo, redo and Enter replayed as a keydown (⌘Z, built from a second test of the platform) | replayed through `undo`, `redo` and `enter` | An app that rebinds undo (`undo.keys(["Mod-u"])`) kept its replay. |
| code-block | `CodeBlockOptions.leaveOnTripleEnter`, `leaveOnArrowDown`, `leaveOnClosingFence` | `leaveCodeOnTripleEnter()`, `leaveCodeOnArrowDown()`, `leaveCodeOnClosingFence()`, extensions beside `codeBlock()` | Each option only added one binding inside; as extensions they compose like the composer's key behaviours. `check-api.mjs` fails an options interface with more than three boolean fields. |
| extensions/typography | `TypographyOptions` of ten booleans (`quotes`, `guillemets`…) | `rules?: readonly TypographyRule[]`, `defaultTypographyRules` | One list of named groups in place of a bundle of booleans: `[...defaultTypographyRules, "guillemets"]` adds one. |
| extensions/clipboard | Notion's paste wrote math, mention, to-do, toggle, callout and code markup itself | `pastedBlockParsers`, `pastedInlineParsers` facets (`PastedBlockParser`, `PastedInlineParser`, `PastedBlockContext`, `PastedBlock`); checklist, flat lists, toggle lists, callouts, code-block, math and mentions each read their own kinds | A node of a package can take part in Notion's paste, and a renamed one can't silently break it. A placeholder no reader takes is its text (an equation's TeX, a date's day), as before where the schema had no such node. |
| registry/slash-menu | `keysOf(shortcut)` | removed: `keyLabels(shortcut)` from `editor-tooltip` | It shadowed core's `keysOf(state, command)` with another meaning, and only renamed `keyLabels`. |
| registry/slash-menu | `runBlock` dispatched the `/query`'s deletion, then ran the command | one transaction, `sequence(deleteRange, command)`; a command that doesn't apply still clears the query | One undo takes the block and the query back together. |
| registry/formatting-toolbar | `BlockMenu`'s props inline | `BlockMenuProps` | Its props as a type to extend, as the other parts have. |
| registry/editor-menu | `data-menu` read through a cast | `EditorMenuContentProps["data-menu"]` | The menu's name, which scopes its tokens, is a typed prop. |
| react | parts merged their ref with a forwarded one by hand; the latest-callback ref written out at each hook | `useMergedRef(own, passed)`; `useLatest` inside | One way to give a part's element to both. `Editor.Root` is now its hooks (`useRebasingDispatch`, `useDeferredContent`, `useAddedExtensions`, `useModeProp`), and it and a `<ProseMirror>` of the app's own keep one stack of compartment asks; no props change. |
| all packages | optional options and props typed `?: T`, refusing an explicit `undefined` under `exactOptionalPropertyTypes` | `?: T \| undefined` throughout; core's `Filled<T>` for what a facet's `combine` fills in | The repository compiles with `exactOptionalPropertyTypes`, and a caller with it can forward an option it was given, as with Base UI's props. `Required<Options>` kept `undefined` under the flag, so a combined config is `Filled<Options>`. |

### Renamed (audit 25)

| Package | Was | Is | Why |
| --- | --- | --- | --- |
| extensions/clipboard | `notionBlocks`, `notionInlines`, `NotionBlockReader`, `NotionInlineReader`, `NotionContext`, `NotionBlock` | `pastedBlockParsers`, `pastedInlineParsers`, `PastedBlockParser`, `PastedInlineParser`, `PastedBlockContext`, `PastedBlock`; each parser names its `source` (`PasteSource`, `"notion"`) | Named for what they do, parse blocks pasted from another editor; Notion is in the values, not the API. |

### Additions (audit 25)

| Package | Before | After | Reason |
|---|---|---|---|
| react | `useLatest`, `useIsomorphicLayoutEffect` private to the package; eight raw `useLayoutEffect`s and hand-written latest refs in other packages and the registry | `useLatest(value)`, `useIsomorphicLayoutEffect`, `SetRef` exported; `check-helpers.mjs` refuses `useLayoutEffect` outside `react/src/layout-effect.ts`, the registry included, and Biome checks the new hook's dependencies as `useLayoutEffect`'s | One way to read the latest props from a callback made once, and no SSR warning on React 18. `Part` merges refs with `useMergedRef`. |
| composer/react | `Composer.Root` connected its handlers again whenever one changed identity, so on every render with inline handlers | connected once per view; each handler is read from the latest props as the box calls it | An inline `onSend` no longer reconnects the box (or restarts its uploads' check) each render. |
| find/react | `Find.Input` copied the query into state of its own and synced it back in a layout effect | it shows the editor's query, which typing sets in the same event | One copy of the query, and no frame where the field and the editor disagree. |
| link-popover/react | `useLinkPreview` took in the selection's target in an effect, a frame late | it takes it in as it renders, as React does state from props | No frame shows the card behind the selection. |
| extensions/flat-list | a toggle could hold a list or a toggle heading as its first block (after a paste, a join or a step of a command), and the fold took those blocks for its summary | such a toggle is an item that folds nothing until it has a line first: no arrow, and a fold it had is let go | A fold hides what is under a line; an edit at the end of a summary made of blocks reached the lines it hid. The fold fuzz no longer leaves the shape out. |
| core/binding, react | the untracked-input reader reached prosemirror-view's `domObserver` and `domSel`, and the click count its `input.lastClick`, through casts, unchecked | `readMutations(view, mutations)` in `core/binding` and the click count's reset behind one module (`view-internals.ts`) that checks each private shape before using it | A prosemirror-view release that changes one makes the feature step aside (the input is replayed, the click count is left as it is) rather than throw; the two casts go. |
| review (suggest mode) | one 907-line module of fix-up passes, a bare `catch {}`, and five one-bug repro tests | `suggest/` split into `marks`, `settle`, `record` (four named stages, each with what it guarantees; `inexactness` names why the library's record is set aside, and the library's error is kept, not swallowed, and given to `onBlocksReplaced`), `composition` and `find`; a seeded invariant fuzz (`test/fuzz/suggest.fuzz.test.ts`) over edits, compositions, undo and a prosemirror-collab peer | No API change. The fuzz found and this fixes: an empty mark step the library records, which a collab rebase drops with history's event (undo did nothing after a peer's edit); a composition over a range, re-applied at the wrong place; a composition during a collab rebase, left unsuggested; text a peer deleted mid-composition, brought back; a struck block's break half left as an extra paragraph by a later edit; a crash settling blocks a break joins. |
| react (tokens) | `tokens.css` hand-written, `tokens.stylex.ts` generated from it; ~380 tokens read with a fallback, a look's or a scoped part's (`--editor-<menu>-menu-*`, `--editor-composer-*`, `--editor-outer-*`) declared nowhere; a look could set a name nothing reads | `@editor-components/react/tokens`: the manifest (`defaultTokens`, `unsetTokens`, `menuScopedTokens`, `menuScopes`, `composerScopedTokens`, `commentPopoverScopedTokens`, `editorTokens`, `isEditorToken`, `EditorToken`); `tokens.css` and `tokens.stylex.ts` are written from it; `check-css` refuses an `--editor-*` name a stylesheet, look, part, registry item or the demo sets or reads that it doesn't declare. Slack's look drops `--editor-menu-separator` and `--editor-toolbar-disabled`, which nothing read, and its private `--editor-menu-accent` | Every token is public API, so it is listed once, typed, and a typo or a dead token fails the check. The registry's scoped parts take their token lists from it. Parity 11's tokens (the emoji grid's, `--editor-markdown-marks-color`, the beside toolbar's) are in it. |
| repository | `check-api`'s boolean rule matched `x?: boolean;` by line; `check-helpers` matched `.attrs.x` by line; Biome's warnings passed `npm run check` | both read the syntax tree (`scripts/rules.ts`): `boolean \| undefined` counts, and destructuring `node.attrs` is refused; `test/checks.test.ts` holds each to a fixture; `biome check --error-on-warnings` | A guard that can't fail guards nothing; `exactOptionalPropertyTypes` had blinded the first, and the second let eight untyped reads through. |

### Additions (parity 11)

| Package | Before | After | Reason |
|---|---|---|---|
| extensions/history | `HistoryOptions.groupWords` | `HistoryOptions.group: UndoGrouping` (`"nearby"`, `"burst"`, `"typing"`, `"word"`) | What one undo takes back is one named policy: a chat box undoes its last burst of typing and formatting at once, a page undoes each structural edit on its own, a composer a word at a time. |
| basic | (none) | `BasicExtensionOptions.history` | A page sets its undo grouping without a second `history`. |
| autocomplete | (none) | `CompletionListOptions.columns`, `UseCompletionListOptions.columns`, `Autocomplete.List`'s `columns`; `completionKeys.nextInRow`, `previousInRow` (now `left`, `right`, see Phrases and direction) | A completion list laid out as a grid (emoji, twelve to a row): ↑ ↓ move a row and ← → an option, as named commands. |
| emoji | `:` ranked by the store's shortcode order | exact shortcode, then shortcodes it starts, then later words it starts, then keywords; each tier by your picks, then the search engine's order | `:smi` leads with 😃 and 😄, as the apps do, rather than 😏. |
| registry/emoji-menu | `EmojiMenu({ className })` | `EmojiMenu({ columns, limit, minQuery, matchBy, className })`, `EmojiMenuProps`, `EmojiMenuRow`, `EmojiMenuCell` | The list and a grid are parts the menu composes; how it finds emoji is `useEmojiCompletions`' options. |
| registry/autocomplete-menu | (none) | `AutocompleteMenu.List`'s `columns` | Its options as a grid. |
| registry/page-editor | (none) | `PageOptions.history` | Passed to `basicSetup`, with `quoteTrigger` and `lists`. |
| extensions/markdown-marks | (new entry) | `markdownMarks({ delimiters? })`, `MarkdownMarksOptions` | Keeps `**`, `*`, `` ` `` and `~~` in sight around marked text as decorations; the document and its Markdown are unchanged. Token `--editor-markdown-marks-color` (unset, falls back to `--editor-muted`). |
| registry/formatting-toolbar | `placement: "after" \| "above"` | `placement: "beside"` | Right of the text column, level with the selection, while what the text scrolls in has room; after the selection where it hasn't. |
| registry/link-popover | (none) | `ToolbarLinkField`, `ToolbarLinkFieldProps` | The selection toolbar turns into the link's field (back, address, Remove) in place of a popover under it, as Linear's does; while it holds the field, the popover steps aside, so one part edits a link at a time. |
| extensions/blockquote, basic, registry/page-editor | `enter.handler(leaveQuote)` written into the page | `BlockquoteOptions.enter` (`"continue"`, `"leave"`), `BasicExtensionOptions.quoteEnter`, `PageOptions.quoteEnter` (a page's default `"leave"`) | Whether Enter goes on quoting until an empty line (Markdown, Linear) or ends a one-block quote (Notion) is the quote's behaviour, set by name. |
| react (tokens) | `--editor-menu-emoji-width` inside `min()` | used as the width, `max-content` allowed; `--editor-menu-emoji-cell-size`, `--editor-menu-emoji-cell-glyph-size` | A `:` list that fits its rows, and a grid's cells. |

### Audit 26

| Package | Before | After | Reason |
|---|---|---|---|
| core | `isHistoryTransaction(tr, state)`, beside prosemirror-history's own `isHistoryTransaction(tr)`; `historyTransactions`, `skipHistory` and `skipsHistory` in `remote.ts` | `isUndoRedo(tr, state)`; the history helpers in `core/src/history.ts` | Two functions of one name with two signatures were in scope in every history module. |
| core | other packages read and set ProseMirror's `composition` meta | `imeCompositionOf(tr)` (an IME's composition, by the view's number, or null), `setUndoGroup(tr, group)`, `undoGroupOf(tr)`; `check-helpers` refuses `getMeta`/`setMeta("composition")` outside core | The meta means two things: the view numbers an IME's compositions from 1, and prosemirror-history merges edits that share a value. `group: "burst"` set it on every edit, so the character limit and the suggest mode, reading it as an IME's, let every edit through. One module owns both meanings; a cross-feature fuzz (`test/fuzz/history.fuzz.test.ts`) runs every grouping against the limit and the suggest mode. |
| extensions/history | `UndoGrouping = "nearby" \| "burst" \| "typing" \| "word"`, chosen by a nested ternary | `UndoGrouping = (edit: UndoEdit) => "join" \| "split" \| "nearby"`, `UndoEdit`, `undoGrouping.{nearby,burst,typing,word}`; `group: undoGrouping.burst` | A grouping is a policy, so an app writes its own (undo a whole message, a sentence) without a new release; the built-ins are values of that type. |
| basic, registry/page-editor | `quoteTrigger`, `quoteEnter` | `blockquote?: BlockquoteOptions` (`trigger` `'"'` by default here; a page's `enter` `"leave"`) | Every other bundled extension's options nest under its name (`codeBlock`, `blockKeys`, `color`, `clipboard`, `history`); the quote's were flattened and its `enter` union retyped. |
| react (tokens) | `defaultTokens` (comment strings and `[name, value]` pairs in one array, fallbacks in the prose), `unsetTokens`, `menuScopes` (the registry's 13 menu names), `--editor-outer-*` in `EditorToken`; 1326 names | `tokenGroups: TokenGroup[]` of `TokenSpec { name, value?, fallback? }`, `TokenName`; a menu's own tokens under any menu name (`--editor-<name>-menu-*`); `--editor-outer-*` the registry's own, refused in a look; 763 names plus the scoped families | The frozen tier is what a look may set. A fallback is data: tokens.css lists each unset token with it, and `check-css` refuses a read that falls back elsewhere (or a token with a default read with one), a declared token no part or registry item reads or sets, and an `--editor-outer-*` name outside the registry. The cascade layers are listed once (`react/scripts/layers.ts`), for the generator and the check. |
| react (tokens), demo | `--editor-menu-description`, `--editor-presence-active`, `-away`, `--editor-hint-foreground`, `--editor-broadcast-background`, `-foreground` (slack.css), `--editor-swatch-checked-ring` (notion.css) | `--slack-*`, `--notion-*` in the demo's `scenes.css` | Only the demo's own scenes read them: they were the app's chrome, not the editor's. |
| extensions/clipboard | `PasteSource = "notion"` (closed); `PastedBlock` with Notion's `properties`, `format`, `content`; `PastedBlockContext` with Notion's `rich`, `text`, `words`; `PastedBlockParser`, `PastedInlineParser` of any source | `interface PasteSources { notion: { block: NotionBlock; context: NotionBlockContext } }`, `PasteSource = keyof PasteSources`; `PastedBlock { id, type }` and `PastedBlockContext<Block> { el, children }` every source has; `NotionBlock`, `NotionBlockContext`; `PastedBlockParser<Source>`, `PastedInlineParser<Source>` typed by their source | A frozen facet with a generic name had Notion's shape, so a second source would have broken it. A source is now a key of an interface (declaration merging adds one, `test/paste-sources.test.ts`), and each parser names the source it reads. |
| toolbar/react, registry/formatting-toolbar | `useBesideColumn`, `useDock` and the placement's resolution, private to the registry item (read `document` and `window`, and measured the popup once) | `useBubblePlacement(menu, { placement, offset, dock })`, `BubblePlacement`, `BubblePlacementResult`, `UseBubblePlacementOptions`; `BubbleToolbarProps.placement: BubblePlacement` | Geometry is headless behaviour, copied into every app with the registry item; in the package it reads the editor's own document (a frame's), refits as the popup's width changes, and is tested for each placement, on a phone or not, with room or without. |
| link-popover, registry/link-popover | `linkFieldInToolbar`, a facet private to the registry item | `linkEditorHost` (`"popover"`, `"toolbar"`), `linkEditorOf(state)` | A toolbar of your own can take the link's field, and the popover steps aside, through the package. |
| review | `inexactness`'s reason and the library's error computed, then dropped | `SuggestionsOptions.onBlocksReplaced(why)`, `ReplacedBlocks { reason, error? }` | Why an edit was recorded as its blocks replaced reaches the app's log; the suggest fuzz checks each report says why, and only a throw carries an error. |
| autocomplete/react, registry/autocomplete-menu | a list with `columns` was a `listbox` of options laid out in CSS grid rows | `role="grid"`, its sections `rowgroup`s, `Autocomplete.Row` (`role="row"`, `RowProps`), each `Item` a `gridcell`; the registry's `List` puts each row's items in a `Row` (a subgrid) | A screen reader hears the emoji grid as rows and columns, which the arrow keys already moved through. |
| core/binding | (none) | `carryOver(from, to, selection)` | A transaction made in place of another takes its selection, stored marks and scroll in one place; the suggest record did it three times. |
| emoji/react | `interface UseEmojiCompletionsOptions extends EmojiCompletionsOptions {}` | `type UseEmojiCompletionsOptions = EmojiCompletionsOptions` | An alias says it is the same options, not an empty interface. |

### Additions (parity 12)

| Package | Before | After | Reason |
|---|---|---|---|
| extensions/markdown-marks | delimiters always shown | `MarkdownMarksOptions.show` (`"always"`, `"atCaret"`) | A composer that hides its Markdown until you edit it shows the delimiters only around the runs the caret is in or beside; `delimiters` says which marks show any. |
| emoji | ties broken by the search engine's order | `EmojiCompletionsOptions.rank: EmojiRanking` (`"common"`, `"shortest"`, a list of shortcodes), `EmojiCompletionsOptions.keywords: EmojiKeywords`; `useEmojiCompletions` and the registry's `EmojiMenu` take both | How an app orders its `:` list is its data, not a special case: a chat app lists the shortest shortcode first, another app its own order, and finds emoji by words the data lacks. |
| extensions/flat-list | Shift-Tab on a line in an item's body took the blocks after it out beside it | the item splits there: the line becomes an item of the same kind beside it, the blocks after it nested under it | An outdented block takes what came after it as its children, as Notion's does, without a new item of their own. |

### Audit 27

| Package | Before | After | Reason |
|---|---|---|---|
| core | `setUndoGroup` wrote ProseMirror's `composition` meta, so a grouping that placed an IME's edit wrote over the view's number | `setUndoGroup` and `undoGroupOf` use a meta of their own; core's `filterDispatch` hands the group to prosemirror-history only on a transaction no IME made | Under `undoGrouping.burst` or `typing`, an IME's text was cut by the character limit and suggested mid-composition: the second time one meta's two meanings collided. Now no one but the view writes `composition`, and the history fuzz's `compose` step checks the text goes in whole and unmarked. |
| extensions/history | a grouping placed a transaction appended to another (the suggest mode's record of a composition) | appended transactions stay in the step of the one they follow | prosemirror-history keeps them together; a `"split"` broke the composition's undo in two. |
| extensions/clipboard | `handlePaste` read Notion's clipboard type alone, with Notion's parsers, so a source merged into `PasteSources` typed but never ran; `parsersOf(parsers, source)` private | `pasteSourceReaders` (`PasteSourceReader { source, type, toHTML(data, doc, state) }`), Notion's the first `clipboard` adds; `parsersOf(state, source): PasteSourceParsers<Source>` public; the facets typed by indexing a map of sources (`BlockParsers[Source]`), so the published `.d.ts` stays open to a merged source | A source is open at run time as well as in its types: paste dispatches on each reader's clipboard type. `check:install` compiles a source merged through the published entry, and a test pastes one through the view. |
| review | `onBlocksReplaced` called from inside the suggest mode's dispatch filter, through a facet of listeners of its own (`blocksReplacedListeners`); `ReplacedBlocks.reason` a sentence | `blocksReplaced`, an effect on the recording transaction, heard once it is applied (`onEffect(blocksReplaced, …)`; `onBlocksReplaced` is that listener); `ReplacedBlocks { reason: BlocksReplacedReason, message, error? }`, the codes `"not-invertible"`, `"cursor-in-struck"`, `"cursor-moved"`, `"struck-taken"`, `"settles-differently"`, `"threw"`, their words in `blocksReplacedReasons` | Events are effects heard by `onEffect` (`api-conventions.md`), so a transaction a later filter drops is never reported; a log switches on a code, not on prose. |
| react (tokens) | `TokenGroup { doc, tokens }`, the group's prose describing (and restating the fallbacks of) tokens of its own and others', many tokens attached to the group before them (`--editor-link` under an error's text, `--editor-border` under suggestions, `--editor-radius` under heading margins); 166 groups | `TokenGroup { heading, tokens }`, `TokenSpec.doc` per token; 93 groups, each token with its part; tokens.css writes each unset token's fallback from the data | `tokens.css` is the public docs. `check-css` now refuses a heading that names a token or speaks of fallbacks, a token's doc that names a token outside its group or its own fallback, and a token no file uses beside any of its group-mates. |
| link-popover, link-popover/react | `linkEditorHost: Facet<"popover" \| "toolbar">`, the union written out three times; `useLinkPopover().open` true while a toolbar held the field (only the registry's popover checked) | `type LinkEditorHost`; `useLinkPopover().open` is false while a toolbar holds the field | The facet said the popover steps aside; a popover of your own built on the hook now does. |
| extensions/markdown-marks, emoji | `show: "atCaret"` beside kebab-case values (`edit: "in-place"`, date orders); `rank: EmojiRanking` | `show: "at-caret"`; `rank: EmojiRank` | One casing for string values, kebab-case as `data-*` values are (`api-conventions.md`, "Options and names"), held by `check-api`; a type named for a value of the option. |
| core | each facet of options listed every option by hand (`inputs.find((input) => input.limit !== undefined)?.limit`), in emoji, composer and autocomplete | `combineConfig(inputs, defaults)`, `CombinedConfig` | CodeMirror's `combineConfig`: a new option is one default, not a new line in every `combine`. |
| autocomplete/react, registry | the preview beside the highlighted row measured inside the registry's 793-line `autocomplete-menu`; `block-menu` (713) and `formatting-toolbar` (682) one file each | `useCompletionPreview(popup, { open, highlighted, preview })` → `{ preview, top }`, `CompletionPreview`, `UseCompletionPreviewOptions`; registry items `autocomplete-menu-state`, `autocomplete-row`, `menu-placement`, `block-menu-state`, `block-menu-sections`, `toolbar-buttons`, each re-exported from its old item; `commandOf`, `useRunnable` in `block-types` | Headless behaviour in the package; each registry file a part of one concern under ~400 lines, so an app copies what it restyles. |

### Additions (recipes)

No package's API changes. The registry gains the app recreations as blocks, and what they share as items.

| Package | Was | Is | Why |
| --- | --- | --- | --- |
| registry | the gallery's scenes, in the demo | `notion-page`, `linear-issue`, `slack-composer`, `chatgpt-composer`, `claude-composer` (`registry:block`, several files each) | Each recreation installs with one `shadcn add`. The gallery renders these same files in a window, so it shows what installs. Product names are only in block names and their files, never in an item that another item imports. |
| registry | the demo's `StylePortal({ styleId })`, `ld`, `Avatar`, `people`, `useConversation`, `SentFiles`, `SlackLinkDialog`, `PageComments` | `style-portal` (`StylePortal({ style, palette })`, `lightDark`), `user-avatar` (`UserAvatar`), `sample-data` (`people`, `simulateSearch`, `blobUpload`), `chat-thread` (`ChatThread`, `useSimulatedChat`, `SentFiles`), `link-dialog` (`LinkDialog`), `comment-threads` (`CommentThreads`), `guess-language` (`guessLanguage`) | What more than one scene used becomes one item, named for what it does. |
| demo style (Claude) | `ClaudeComposer` (the box) | `ClaudeBox`; `ClaudeComposer` is the box with the model and mode under it | The block's main component is the whole of what the scene shows under the greeting. |

### Round 10

| Package | Before | After | Reason |
|---|---|---|---|
| extensions/clipboard, code-block, math, mentions | `NotionBlock`, `NotionBlockContext` and `PasteSources.notion` in `/clipboard`; `clipboard` reading Notion's JSON; checklist, flat lists, toggle lists, callouts, code blocks, math and mentions each registering a Notion parser | `/clipboard/notion`: `notionPaste()`, `NotionBlock`, `NotionBlockContext`, and `notion` merged into `PasteSources` from there; `interface PasteSources {}` in `/clipboard`; `pasteSourceReaders: Facet<PasteSourceReader<PasteSource>>` | The main entries name no product (`check-api` fails on one). Notion's format is read in one place, writing each kind as the HTML its node already parses, so no package carries a Notion parser, and an app that never pastes from Notion never loads one. |
| extensions/flat-list | Shift+Tab on a line in a toggle's or item's body made it an item of the same kind (a toggle with an arrow) to hold the blocks after it | `ListKind` adds `"plain"`: a block with blocks under it and no marker, unwrapped once nothing is under it | The outdented line stays the plain line it was, as Notion keeps it; Markdown writes its blocks side by side. |
| registry (block-menu, block-handle) | `onSuggestEdits(block)`, a host callback for ⌘⇧⌥X and a Suggest edits row | `suggestEdits`: the row is a switch, and ⌘⇧⌥X too, between editing and suggesting (`setMode`) | Suggesting is a mode the editor already has; the menu switches it rather than ask the host to. |
| registry (block-menu, block-handle) | Move to only as an item of the host's own in `children` | `moveTo: { destinations, onMove }` and `MoveToSubmenu`: the host's places in a filtered submenu; the block is handed over as a `Slice` and deleted here | Notion's Move to, with no page picker built in. |
| registry (editor-menu) | A submenu's row opened only on hover, or from the keys | `EditorSubmenu` opens on a click of its row as well | A press before the hover delay, or with a pointer already still on the row, did nothing. |

### Round 11: Move to, recipes' shared parts

| Package | Before | After | Reason |
|---|---|---|---|
| extensions/block-actions | Move to deleted the block inside a command and handed it to the host before the dispatch was known | `moveBlocksOut(to): Command`, `blocksMovedOut: EffectType<MovedBlocks>`, `MovedBlocks { to, content: Slice }`: the delete carries the blocks in an effect, heard once applied; only in the `"edit"` mode, marked `allowDocChange`, kept out of history | A refused dispatch, a rejected suggestion or an undo left the blocks in both places. A move can't be a suggestion, so it isn't one. |
| review | `proposeEdit` recorded every edit as a suggestion | an edit the command marks `allowDocChange` goes through as it is | As the suggest mode lets the app's own changes through; `proposeEdit(moveBlocksOut(…))` moves rather than strikes. |
| registry (block-menu, block-handle) | `onMove` called by the menu before the delete | `onMove` heard through `useMoveTo(moveTo)` (in `BlockHandle`), after the move is applied; Move to left out while suggesting; `MoveToSubmenu` takes `destinations` | The host hears of a move the editor made, never of one it refused. |
| toolbar | `Toolbar.Button` enabled exactly when its command applies | `enabled?: (state) => boolean` | A button that stays on with nothing to do (Notion's Clear format) no longer needs a command that claims it ran. |
| mentions/react | `MentionView` drew the `icon` attribute only | `MentionView` takes `iconElement` and `labelElement`; `MentionViewProps` | An app's chip is the same slots with its own icon, not a copy of the view. |
| registry | three apps' own mention chips, two model lists, two tooltip helpers, menu scopes in `editor-menu` | `mention-chip` (`mentionChips({ kinds, fallback })`), `model-menu` (`ModelOption`, `ModelMenuItems`, `ModelList`, `ModelOptionLabel`), `EditorTooltip({ className })` with `[data-slot=editor-tooltip-keys]`, `scoped-tokens` (`scopedTokens`, `useMenuScope`, moved from `editor-menu`) | Recipes pass data to shared parts. Scopes stay inline styles: a menu's name is any a host gives, and CSS can't build a property name from an attribute. |

### Audit 28: diagnostics

| Package | Before | After | Reason |
|---|---|---|---|
| core | Errors and warnings in prose only | `editorError(code, message, { kind, cause })`, `isEditorError(error, code?)`, `logWarning(code, message)`; types `DiagnosticCode`, `EditorDiagnostic`, `EditorError`, `EditorErrorOptions` | A test, a log or an error boundary switches on a code, not on words that may change. |
| all packages | `throw new Error(…)`, `new RangeError(…)`, `console.warn(…)` | the same classes, each with a `code` (`<package>/<what>`, 56 codes, listed in `api-conventions.md`); a warning ends with `[code]`; a completion source's failure is logged as `autocomplete/source-failed` with the source's error as its `cause` | Codes are API; messages aren't. `check-diagnostics` refuses an error or log without one and keeps the table current. |

### Audit 28: Markdown round trip, plain items

| Package | Before | After | Reason |
|---|---|---|---|
| markdown | Line-start escapes keyed to where a text node starts; a rule couldn't say what may not follow it | `MarkdownRule.escapeAfter` (a node's name to the characters escaped right after it), `closedBefore(state)` (the closing delimiters just written); escapes keyed to where the output line starts; whitespace at a mark's ends moved out before writing | Reads back as it writes by construction: the page fuzz runs 300 seeds and the inline fuzz 500, with no failing seed. |
| math | An equation with a space or a digit after it written as HTML | always `$…$`, read as pandoc reads it; a digit after it written as a reference | One syntax, which other tools read. |
| extensions/flat-list | `ListKind` included `"plain"`, so `toggleList({ kind: "plain" })` compiled and did nothing | `ListKind` is the four kinds a command makes; `ItemKind = ListKind \| "plain"` is what an item holds | No command makes a plain item, so none takes one. A bare plain item a merge leaves is tidied by the next edit in it, not on receipt, where every peer's lift would merge into copies of its line. |

### Headless parts on Base UI

| Package | Before | After | Reason |
|---|---|---|---|
| react | `Part`, `PartProps`, `PartTag`, `RenderProp` | removed; parts are built with Base UI's `useRender` and `mergeProps`, their props `useRender.ComponentProps<T>` | One way to take `render`, Base UI's own: its function form gets `(props, state)`, and a part's state is written as `data-*` from one `state` object. |
| react | (none) | `defaultAction(handler, action)` | The app's handler, then the part's action unless it was prevented: the one shape every button part had written by hand. |
| composer | `data-empty="true"` and the other root and Send flags | `data-empty=""`, a bare flag | As every other part's state and Base UI's. |
| toolbar | `Root`, `Group`, `Separator` on React Aria's `useToolbar` and `useSeparator`; `RootProps` with `aria-orientation` | Base UI's `Toolbar.Root`, `Toolbar.Group`, `Toolbar.Separator` (`orientation`, `loopFocus`); `Button` is Base UI's `Toolbar.Button`, `focusableWhenDisabled`, inside a `Root`; `GroupProps` exported | Roving focus that returns to the last button, from the primitives the registry already composes. |
| find | `Toggle` a React Aria toggle button; the count announced by `@react-aria/live-announcer`; `Root` a `useLandmark` | `Toggle` is Base UI's `Toggle` (`data-pressed` beside `data-selected`); the count is a polite live region in `Root`; `Root` is `role="search"`, and F6 moves focus between the text and the open bar | No React Aria for one toggle and an announcement; a search landmark is native, and F6, which React Aria's landmark gave, is the bar's own key. |
| link-popover | `Input` on `useTextField`; `Open` on `useLink`; buttons on `useButton`, no `onClick` | plain elements through `useRender`; the buttons take `onClick`, run before their action and able to prevent it | The same handler order as every other part. |
| page | the cover's drag on React Aria's `useMove` | a pointer-capture drag; ArrowUp and ArrowDown move it, Enter keeps it and Escape puts it back | One gesture, no dependency for it. |
| table | `mergeProps` from React Aria | Base UI's `mergeProps` | |
| emoji | prop getters merge as React Aria's `mergeProps` | as Base UI's: both handlers run, the caller's ref kept | |
| emoji, find, link-popover, page, table, toolbar | peers `react-aria`, `react-stately`, `@react-aria/live-announcer` | peer `@base-ui/react` (optional, as `react` is), as every package with React parts now has | |

### Static tokens

A part's own tokens are plain CSS on the part, which a user can read and edit in their stylesheet,
not inline styles a registry hook computes at runtime; and the chrome's defaults read shadcn/ui's
theme variables, so no adapter stylesheet is needed.

| Package | Before | After | Reason |
|---|---|---|---|
| react (tokens) | `menuScopedTokens`, `--editor-<name>-menu-*` under any menu's name, `--editor-action-menu-*` | removed: `[data-menu="<name>"] { --editor-menu-* }`, `[data-slot="editor-menu-content"]` for every Base UI menu | A selector the user owns instead of fallback chains built in JavaScript; `isEditorToken` no longer accepts any `*-menu-*` name. |
| react (tokens) | `composerScopedTokens`, `--editor-composer-h1-size` and the rest of the text's tokens | removed: `[data-slot="message-composer"] { --editor-h1-size }` | The same tokens the page reads, set on the box. |
| react (tokens) | `commentPopoverScopedTokens`, `--editor-comment-popover-*` | removed: `[data-slot="comment-popover"] { --editor-composer-background }` | Same. |
| react (tokens) | (read through a scope) | `--editor-color-menu-width`, `--editor-turn-into-menu-width`, `--editor-turn-into-menu-max-height`, `--editor-toolbar-menu-width`, `--editor-language-menu-max-height` | Parts read them by name, so they are declared tokens. |
| react | `shadcn.css` | removed | The chrome tokens default to shadcn's variables (`var(--popover, light-dark(…))`), so a shadcn app needs no adapter and the `init` item imports one stylesheet fewer. |
| registry | `scoped-tokens` (`scopedTokens`, `useMenuScope`) | removed | Nothing builds tokens at runtime. |

### Registry on shadcn primitives

The registry's items build on the user's own shadcn/ui parts, declared as `registryDependencies`
(`button`, `separator`, `input`, `input-group`, `textarea`, `toggle`, `kbd`, `tooltip`, `popover`,
`dropdown-menu`, `dialog`, `avatar`, `checkbox`), as shadcn's blocks do; a restyled `Button` reaches
the toolbar. Each `ui` item is one file with `data-slot` on every part, `ref` as a prop and no
module state. Floating parts the editor anchors (to the selection, the caret, a block) or portals
into its container keep Base UI's positioner in the item's own file, as shadcn's `combobox` does
for `anchor`.

| Package | Before | After | Reason |
|---|---|---|---|
| toolbar | `Toolbar.Button`'s `command` required | optional: without one it is only one of the toolbar's controls, for what it renders (`render={<EditorMenuTrigger />}`) | A menu's trigger joins the toolbar's arrow keys through the same part. |
| extensions/color | (none) | `rememberColor(picked)`, `recentColorsOf(state)`, `applyLastColor`, `PickedColor` (`kind: "color" \| "background"`) | The colors picked lately are each editor's plugin state, not a registry module's, so two editors keep two histories and tests start clean. `applyLastColor` fails before any pick, so ⌘⇧H's own background applies. |
| react (tokens) | (none) | `--editor-toolbar-font-weight` | A toolbar button over shadcn's `Button` keeps the toolbar's weight rather than `font-medium`. |
| registry | `editor-menu` in five files (`editor-menu-items`, `editor-submenu`, `editor-menu-surface`, `editor-menu-focus`); `ItemContent`, `OpenSubmenu`, `highlightedMuted`, `scrollFade` exported | one `editor-menu.tsx` on the user's `dropdown-menu` (root, trigger, groups, submenus); `EditorMenuShortcut` and `EditorMenuContentProps` exported, the internals not | One readable file per item, as `dropdown-menu.tsx`. |
| registry | `calendar` (`components/ui/calendar.tsx`, `Calendar`, `CalendarDayButton`) | `editor-calendar` (`EditorCalendar`, `EditorCalendarDayButton`) | It installed over the user's shadcn `calendar`. |
| registry | `block-menu-parts`, `block-menu-code`, `block-menu-move-to` files of `block-menu-sections`; `page-header-pickers`, `page-settings-menu` files of `page-header`; `media-picker` a file of `media-controls` | each merged into its item's one file; `block-menu` and `autocomplete-menu` no longer re-export other items' names | One file per item, no item re-exporting another's internals. |
| registry | `embed-provider-*`, `embed-providers` typed `registry:ui` | `registry:lib`, imported as `@/lib/<name>` | They are data, not components. |
| registry | `rememberColor`, `useRecentColors`, `applyLastColor` in `color-menu` (module state) | from `@editor-components/extensions/color`; `useEditorState(recentColorsOf)` | No hidden module state. |
| registry | `toolbarButton` a whole button's classes; `ToolbarSeparator` a styled `div` | `toolbarButton` the toolbar's look over `render={<Button variant="ghost" />}`; `ToolbarSeparator` renders the user's `Separator` | Build on the user's primitives. |
| registry | any shadcn/ui style | shadcn/ui on Base UI (`base-*` styles, `init --base base`), whose parts the items compose | `EditorMenu` is the user's Dropdown Menu, with the editor's own positioner inside it; Radix's can't hold Base UI's. |
| registry | items on `forwardRef`, run on React 18 | function components taking `ref` as a prop, as shadcn/ui's are; React 19 | They compose the user's shadcn parts, which need React 19 already. The packages' parts keep `forwardRef` and React 18, which `test-react18` checks. |
| registry | `loadDirectory()` and `slackSource` in `slack-composer` (module state) | `new Directory()`, `slackSource(directory)`, `slackMessage(directory)` | Each box loads its own directory. |

### Marijn round: primitives as CodeMirror's, internals behind `/internal`

The API has two layers. On top are the features, each a function returning an `Extension`, and the
presets (`sendOnEnter()`). Under them are the primitives, spelled as CodeMirror spells them:
`Facet.define()`, `Effect.define()`, `Compartment.define()`, and a facet's `.of(value)` for every
built-in extension point (`plugins.of`, `keymap.of`, `inputRule.of`, `nodeSpecs.of`, `markSpecs.of`). The friendly layer (`plugins.of`, `keymap.of` and the presets) sits on those `.of` calls. `Facet.define`, `Effect.define`,
`defineCommand` and `Compartment.define` remain for now; the naming pass removes them. Helpers that
only the sibling packages share moved to `@editor-components/core/internal`, which is not API.
`attrsReader` and `AttrsOf` stay: they give typed reads of a node's attributes without a cast, on
purpose.

| Package | Before | After | Reason |
|---|---|---|---|
| core | `Effect`, `EffectType` interfaces; `SetEffectType` and `set: true` | `Effect`, `EffectType` classes, `Effect.define(spec)` | CodeMirror's `StateEffect`/`StateEffectType`: a type and its values, nothing else. A last-wins read is `effectValues(tr, type).at(-1)`. |
| core | `effectOf(tr, type)` | `effectValues(tr, type).at(-1)` | One reader of an effect's values. |
| core | the `facets` object: `facets.plugins`, `facets.keymaps`, `facets.inputRules`, `facets.nodeViews`, `dispatchFilter`, `blockMarks`, `facets.nodeAttrs`, `facets.nodes`, `facets.marks`, `facets.nodeComponents`, `facets.markComponents` | the facets themselves, exported: `plugins`, `keymap`, `inputRule`, `nodeViews`, `dispatchFilter`, `blockMarks`, `nodeAttr`, `nodeSpecs`, `markSpecs`, `nodeComponents`, `markComponents` | Every contribution is `facet.of(...)`, as in CodeMirror; a facet is named for one input (naming R12). `plugins.of` and the other `define*` helpers are the friendly layer on top, until the naming pass. |
| core | `transactionListener`, `positionFinder` | `transactionListener`, `positionFinder` | Named for one input (R12). |
| core | `command.bind(keys)` | `command.keys(keys)` | A command is a function; `.bind` hid `Function.prototype.bind` (naming R10). |
| core | `new Compartment()` | `Compartment.define(name)` | Every primitive is `X.define`, named for debugging (naming R6). |
| core | `new ViewPlugin(create)` | `ViewPlugin.define(create)` | CodeMirror's `ViewPlugin.define`; the constructor is private. |
| core | 28 modules (median 67 lines) | 14: `facet`, `config` (built-in facets, compartments, resolving), `transaction` (effects and the annotations every plugin reads: remote, history, allowed), `view`, `dom`, `content`, `commands`, `schema`, `changes`, `mode` … | One module per concept, as CodeMirror's `state` package. |
| core | `NodeAttrTarget` | `NodeAttrSpec`'s `type` and `attr` | One flat spec. |
| core | `pluginViewOf(view, plugin)` | `plugin.get(view)` | A view plugin finds its own instance, as CodeMirror's `view.plugin(p)`. |
| core | `StateLike` | `EditorState` | `isActive`, `keysOf` and `isInside` take the state. |
| core | `wrapIn` | removed | `toggleWrap` is the command; prosemirror-commands' `wrapIn` for the rest. |
| core | `AttrType` | not exported | An implementation type of `AttrsOf`. |
| core | `effectsIn`, `changedMapping`, `changedRanges`, `mapPos`, `mapPosOrNull`, `historyTransactions`, `isUndoRedo`, `imeCompositionOf`, `setUndoGroup`, `skipHistory`, `skipsHistory`, `undoGroupOf`, `remoteEffect`, `remoteTransactions`, `positionFinder`, `positionFinderOf`, `keptPositions`, `KeptPosition`, `isComposing`, `watchCompositions`, `isDOMNode`, `addAttrs`, `leafText`, `pasteOneLine`, `textSlice`, `randomId`, `editorError`, `EditorErrorOptions`, `logWarning` | `@editor-components/core/internal` | Shared between the packages, not by apps. Core's root entry has 76 runtime exports (96 before), the built-in facets among them. |
| core | `Extension` written with `never` for its node and mark names | `Extension` | The names default to none. |
| media | `upload.ts`, `uploads.ts`, `uploader.ts`, `state.ts`, `presence.ts`, `placeholder.ts` | `upload.ts` | One feature, one module. |
| (repo) | `check-length`: 400-line file budget | 1200-line smell check | A module is as long as its feature is cohesive, as prosemirror-view's `input.ts`. |
### Audit 29: Markdown writer, diagnostic codes

| Package | Before | After | Reason |
|---|---|---|---|
| markdown | Whitespace moved out of a mark's run in the document; the writer could still part a run (`*~~it~~* ~~and~~`) and drop the mark from the whitespace between | Whitespace moved out of exactly the marks the writer's delimiters stand against, to a fixed point, before writing and after reading; `delimiterFlanks(state, mark, parent, index)` and type `Flank` tell a mark writer what its delimiters will stand between | Markdown written from a document reads back to it by construction: the page and inline fuzzes run 1000 seeds with no failing one. |
| extensions | `em` and `strong` chose `*`, `_` or the element by joins alone; `strike` was always `~~` | One `delimiterWriter` for all three, using a delimiter only where CommonMark reads it one way (else `<em>`, `<strong>`, `<s>`); `<s>`, `<del>` and `<strike>` read as strikethrough | A delimiter between a word and punctuation opened nothing (`5*~~it~~*`). |
| core | `DiagnosticCode` was `` `${string}/${string}` `` | `DiagnosticCode = keyof DiagnosticCodes`; `DiagnosticCodes` (code → package) is written by `check-diagnostics --write` and augmentable | A code autocompletes, and a misspelt one doesn't compile; a third party adds its own as it adds `PasteSources`. |
| core | `allowDocChange` meant both "past the mode's guard" and "never a suggestion" | `allowDocChange(tr)` only lets a change past the guard; `directEdit(tr)`/`isDirectEdit(tr)` keep an edit from being a suggestion (the suggest mode and `proposeEdit` read it); `bookkeeping(tr)` is both and `skipHistory` | A third party letting a write past the `"comment"` mode silently bypassed suggestions and `proposeEdit` (audit 29 N6). Media, embeds and link titles use `bookkeeping`; Move to is a `directEdit`. |
| core | Block suggestions were node marks, which y-prosemirror and loro-prosemirror don't write | `nodeMarksAsAttrs()` and `withNodeMarks(doc)` in `core/binding`: a binding writes each node's marks to an attribute and puts them back from it; `keepsBlockMarks` (facet, true by default) says whether a replica keeps marks on blocks | Another peer got a suggested block's old and new versions as plain content (audit 29 N1). Yjs and Loro carry them; Automerge says false. |
| review | Any edit could be recorded as blocks replaced | Where `keepsBlockMarks` is false, a record that marks a block is refused, with `review/block-marks-not-kept` | Automerge's replica can't hold such a suggestion, so it isn't made. |
| collaboration | `automergeSync` drew each peer's change from its patches alone | The drawing is checked against the replica and what differs replaced from it | @automerge/prosemirror draws changes that arrive together wrong, or throws (audit 29 N7; docs/upstream/automerge-prosemirror-batches.md). |

### Rename pass: features are nouns, primitives `X.define`

The names in [naming.md](./naming.md), applied by `scripts/rename/apply.ts` (its README says how)
and finished by hand where a rename needed a design change. A feature is a bare noun returning an
`Extension`, as CodeMirror's `history()` and Wordgard's `heading()`; `define` is left to the
primitives, which are made by a static `define` on their type; everything an extension holds goes
in through a facet's `of`. The table's first row stands for the 100-odd mechanical renames; every
other row is a change that isn't one.

| Package | Before | After | Reason |
|---|---|---|---|
| (all) | `define<Feature>(options?)`: `defineHeading`, `defineBold`, `defineTable`, `defineMentions`, `defineYjsSync`, `defineMarkdownPaste`, … | `<feature>(options?)`: `heading`, `bold`, `table`, `mentions`, `yjsSync`, `markdownPaste`, … | A feature is a noun, and the call says it is configured here (naming R1, R2). Six characters off the word people type most, and `define` again marks a new identity. |
| extensions | `defineToggleHeading`, `defineToggleList` | `collapsibleHeading`, `collapsibleList` | `toggleHeading` and `toggleList` are commands (R3). The node names stay, as they are stored in documents. |
| autocomplete | `defineAutocomplete` | `autocompletion` | `autocomplete` reads as a verb; CodeMirror's noun form (R3). |
| core | `defineFacet`, `defineEffect`, `defineCompartment`, `defineCommand` | `Facet.define`, `Effect.define`, `Compartment.define`, `Command.define` | Every primitive is made one way, by a static `define` on its type, as CodeMirror's `Facet.define` (R6, R7). |
| core | `NamedCommand`, `CommandOptions` | `Command.Named`, `Command.Options` | The type and its namespace share the name (R8). `Command` is ProseMirror's `Command` type and our value, so no file imports it from `prosemirror-state` (R9). |
| core | `sequence`, `keysOf(state, command)` | `Command.sequence`, `Command.keysOf(state, command)` | Members of `Command`, where autocomplete finds them. |
| core | `addEffects(tr, …)`, `effectValues(tr, type)` | `Effect.add(tr, …)`, `Effect.valuesOf(tr, type)` | Members of `Effect`. |
| core | `withPriority(extension, Priority.high)`, `Priority`; `defineCommand({ priority })`; react's `useKeymap(keys, { priority })` | `Prec.high(extension)` (`highest`, `default`, `low`, `lowest`); `Command.define({ prec })`; `useKeymap(keys, { prec })` | CodeMirror's `Prec`: the wrapper reads in place, and there is one word for it. |
| core | `defineKeymap`, `definePlugin`, `defineInputRule`, `defineNodeAttr`, `defineNodeViews`, `defineDispatchFilter` | `keymap.of`, `plugins.of`, `inputRule.of`, `nodeAttr.of`, `nodeViews.of`, `dispatchFilter.of` | Everything an extension is made of goes in through a facet's `of`; a facet is named for one input (R12). |
| core | `defineNodes(specs)`, `defineMarks(specs)`, `SpecMap`; react's `defineNodeComponents`, `defineMarkComponents` | `nodeSpecs.of({ name: spec })`, `markSpecs.of(…)`; core's `nodeComponents.of`, `markComponents.of` | Record facets keyed by name (R12). A name given at a higher precedence replaces the one below it (`Prec.high(nodeSpecs.of({ doc }))`); two values for a name at one precedence throw a `RangeError` (`core/duplicate-name`). |
| core | `defineBlockMarks`, `blockMarks` | `blockMarks.of`, in `core/internal` | Only the sibling packages add to it. |
| core | `defineMode({ mode })`; `allowDocChange(tr)`, `directEdit(tr)`, `bookkeeping(tr)` | `mode({ mode })`; `mode.allowDocChange(tr)`, `mode.directEdit(tr)`, `mode.bookkeeping(tr)` | What a transaction says to the mode's guard is a member of the mode. `isAllowedDocChange` and `isDirectEdit` are read by the packages only, in `core/internal`. |
| core | `compartment.swap(extension)`, `compartment.reconfigure(state, extension)` | `compartment.reconfigure(extension)`, a command; `settle(state)` in `core/binding` | One way to change a compartment, as CodeMirror's `reconfigure` effect: dispatched like any command. Facet values change as it applies; plugins, keys and views once the view's dispatch settles the state (`dispatchTransaction` and `Editor.Root` do, a view whose state you keep calls `settle`). |
| core | `combineConfig(inputs, defaults)`: an option from the first input that sets it | `combineConfig(inputs, defaults, combine?)`: two inputs setting an option differently throw (`core/config-conflict`) unless `combine` merges them | A conflict settled by the order of inputs was silent: which extension won depended on where it sat in a union. |
| core | `Extension<Nodes, Marks>`, `NodesOf`, `MarksOf` | `Extension` | An extension is opaque, as CodeMirror's: one type, with no node or mark names in it, so no signature carries them. |
| core | 81 runtime exports in the root entry | 45 | The root is the primitives, the built-in facets, a state and its mode, and the commands every editor has. |
| core | `dispatchTransaction`, `filterDispatch`, `addTransactionListener`, `resolveExtension`, `isRemoteTransaction` (root) | `@editor-components/core/binding`, with `settle` | For code that binds a view to a state or a replica, not for features. |
| core | `insertParagraph`, `InsertParagraphOptions`, `isInCode`, `isDOMElement`, `isEditorError`, `keepsBlockMarks` (root) | `@editor-components/core/internal` | Shared between the packages, not by apps. |
| core | `ariaKeyShortcuts`, `isComposingKey` (root) | `@editor-components/react` | What a React field and a key hint use. |
| extensions | `defineText` | removed; `doc()` brings the `text` node | A schema can't exist without `text`, so a separate feature was a call nobody may forget (R20). |
| extensions, code-block, columns, embed, math, media, mentions, page, table, toc | `define<Feature>Markdown()` from each `/markdown` entry, `defineExtensionsMarkdown()`, `CodeBlockMarkdownOptions`, `ColorMarkdownOptions`, `MentionsMarkdownOptions` | removed: each feature brings its rules, and has them as a member, `heading.markdown`, or a function of the options it reads, `codeBlock.markdown({ captions })`, `color.markdown({ highlight })`, `mentions.markdown({ kinds })`. The `/markdown` entries are gone. | A companion call that people must remember beside the feature was the bug (R16). The rules are plain data, so a feature entry still never loads markdown-it (`check-markdown-free`). |
| markdown | `defineMarkdown(rule)`; `markdownRule` and the writer helpers in the root entry | `markdownRule.of(rule)`; the facet, the rule types and the writer helpers in `@editor-components/markdown/rules` | An entry with no markdown-it or prosemirror-markdown in it, which features import (R16). |
| code-block, math, media, mentions, embed, toc, table (`/react`) | `defineCodeBlockViews()`, `defineMathViews()`, `defineImageViews()`, `defineVideoViews()`, `defineFileViews()`, `defineMentionViews()`, `defineDateMentionViews()`, `defineEmbedViews()`, `defineTableOfContentsViews()` beside the root feature | the same-named feature from `/react` (`codeBlock`, `math`, `image`, `video`, `file`, `mentions`, `dateMentions`, `embed`, `tableOfContents`, `table`), the root feature plus its views; the views alone are a member, `codeBlock.views(options)`, `math.views` | One import draws the feature (R16). The root entry still never imports React. |
| basic | `defineBasicExtension(options)`, `BasicExtension`, `BasicExtensionOptions` | `basicSetup()`, no options | A bundle with options is a second, worse API for every feature in it. As CodeMirror's `basicSetup`, copy it to customize (R18). |
| autocomplete, composer, embed, extensions | `completionSources`, `sendRules`, `embedProviders`, `blockTypes`, `pasteLinkChoices` | `completionSource`, `sendRule`, `embedProvider`, `blockType`, `pasteLinkChoice` | A facet is named for one input (R12). |
| media | `defineUploadPresence(presence)` | `uploadPresence.of(presence)`, the facet exported | `uploadPresence` was already the facet; it keeps the name (R20). |
| extensions | `defineFilePasteHandler(fn)`, `defineFileDropHandler(fn)` | `filePasteHandler.of(fn)`, `fileDropHandler.of(fn)` | The private facets, made singular and exported; the wrappers go (R12, R27). |
| emoji | `defineEmojiCompletions(options)`; `emojiCompletions`, the internal `CompletionSource` maker | `emojiCompletions(options)`, the extension; `emojiCompletionSource(options)`, still internal | The extension keeps the noun; the maker is named for what it returns (R20). |
| collaboration | `defineCollaborationCursors(options)`; `collaborationCursors`, the internal plugin maker with the adapters' options | `collaborationCursors(options)`, one feature, with `collaborators` and `idleAfter`; the adapters' activity goes through an internal `cursorsWith` | One cursors feature, which `yjsCursors`, `loroCursors` and `automergeCursors` use over their binding (R20). |
| (repo) | `defineBasicExtension({ lists: "flat" })` in tests | `flatListSetup()` from `@editor-components/test-utils` | A copy of the array with `flatList()`, as an app makes; not published. |

### Phrases and direction

One way to say a word in another language, as CodeMirror's `EditorState.phrases`: core's `phrases`
facet, a record of English to the words to show, read by `phrase(state, english, ...insert)` in
extensions, node views, plugin views and announcements, and by `usePhrase()` in React parts. The
English at each call site is the key. The ten React-only `*Labels` contexts and every `labels` option
go: they reached React parts only, so a node view's placeholder or a live region stayed English. And
which way the text runs is read from the DOM (CodeMirror's `textDirection`), so the arrows, the block
handle and menus follow `dir="rtl"`.

| Package | Before | After | Reason |
|---|---|---|---|
| core | (none) | `phrases`, `phrase`, `Phrases`; `textDirection`, `textDirectionAt`, `Direction` | One phrase mechanism on the state (naming R37), and the text's direction from the DOM. |
| react | `ModeLabels` | `usePhrase()`, `Say`; `useTextDirection()` | A part says its words through the editor's `phrases`, and places itself by its direction. |
| block-handle, code-block, composer, embed, find, link-popover, math, media, page, table (`/react`) | `BlockHandleLabels`, `CodeBlockLabels`, `ComposerLabels`, `EmbedLabels`, `FindLabels`, `LinkPopoverLabels`, `MathLabels`, `MediaLabels`, `PageHeaderLabels`, `TableControlsLabels` | removed; the same words as phrases | A second translation system that missed the document's own DOM. |
| toc | `UseTableOfContentsOptions.labels`, `TableOfContentsLabels` | removed | The view says "Table of contents" as a phrase. |
| extensions | `collapsibleList({ labels })`, `collapsibleHeading(options)`, `ToggleHeadingOptions`, `ToggleLabels`; `checklist({ labels })`, `ChecklistOptions`, `ChecklistLabels` | `collapsibleList({ trigger })`, `collapsibleHeading()`, `checklist()` | "Contents" and "Done" are phrases; a to-do's box is named in `toDOM` and, when translated, by a node view. |
| extensions | `blockTypesOf(state)`: English titles | the titles and descriptions translated, the English title kept as a keyword | One translation names a block type in every menu. |
| autocomplete | `announce` option, `CompletionAnnouncements`, `AnnouncedList`, `defaultAnnouncements` | removed; the counts are phrases (`"$1, $2 results"`) | A live region is always on and says the editor's words. |
| autocomplete | `completionKeys.nextInRow`, `previousInRow`, `openSubmenu`, `closeSubmenu` | `completionKeys.left`, `right` | A command can't know which key ran it, so it is named for its key, as CodeMirror's `cursorCharLeft`, and goes forward or back by the text's direction. |
| block-selection | (English count) | phrases (`"$1 blocks selected"`) | Announced in the editor's words. |
| registry | `BlockTypeLabels`; `SlashMenu`'s `labels` | removed; `useBlockTypes()` reads `blockTypesOf` | The phrases name them. |

### Audit rubric 1: parts as members, an owned undo history

A feature's parts are members of the feature, as Wordgard's `heading.keys` and `codeBlock.spec`
are: what was a top-level `<feature>AttrsOf`, `<feature>Spec` or `<feature>Keys` is reached through
the feature itself, so an entry exports the feature and its commands. 668 exports became 599.

| Package | Before | After | Why |
|---|---|---|---|
| code-block | `codeBlockAttrsOf`, `codeBlockSpec`, `codeCaptionSpec`, `codeFigureSpec`, `leaveCodeOnTripleEnter`, `leaveCodeOnClosingFence`, `leaveCodeOnArrowDown`, `codeLanguages`, `codeLanguageLabel`, `normalizeCodeLanguage`, `targetCodeBlock` | `codeBlock.attrsOf`, `.spec`, `.captionSpec`, `.figureSpec`, `.leaveOnTripleEnter`, `.leaveOnClosingFence`, `.leaveOnArrowDown`, `.languages`, `.languageLabel`, `.normalizeLanguage`, `.target` | Members of the feature. |
| extensions | `calloutAttrsOf`, `checklistAttrsOf`, `colorAttrsOf`, `colorSerializer`, `flatListAttrsOf`, `headingAttrsOf`, `linkAttrsOf`, `isSafeURL`, `normalizeHref`, `orderedListAttrsOf`, `defaultTypographyRules` | `callout.attrsOf`, `checklist.attrsOf`, `color.attrsOf`, `color.serializer`, `flatList.attrsOf`, `heading.attrsOf`, `link.attrsOf`, `link.isSafeURL`, `link.normalizeHref`, `list.orderedAttrsOf`, `typography.defaultRules` | Members. The palette helpers (`paletteCSS`, `matchPalette`, `resolveColor`) stay top-level: apps name a `color` of their own beside them. |
| autocomplete | `completionKeys`, `matchLabel`, `matchKeyword`, `completionOptionId` | `autocompletion.keys`, `.matchLabel`, `.matchKeyword`, `.optionId` | Members. |
| composer | `sendOnEnter`, `sendOnModEnter`, `newLineOnEnter`, `newLineOnShiftEnter`, `cancelOnEscape`, `recallOnArrows`, `editLastOnArrowUp`, `continueListOnSend`, `pasteAsAttachment` | `composer.sendOnEnter()` and the rest | The box's key bindings and behaviours, beside it. |
| character-count | `countText` | `characterCount.countText` | Member. |
| embed, math, mentions, toc | `embedSpec`, `bookmarkSpec`, `embedSerializer`, `genericEmbedProvider`, `mathBlockSpec`, `mathInlineSpec`, `mentionAttrsOf`, `mentionSpec`, `defaultMentionKinds`, `tableOfContentsAttrsOf`, `tableOfContentsSpec` | `embed.spec`, `.bookmarkSpec`, `.serializer`, `.genericProvider`, `math.blockSpec`, `.inlineSpec`, `mentions.attrsOf`, `.spec`, `.defaultKinds`, `tableOfContents.attrsOf`, `.spec` | Members. |
| mentions/dates | `dateMentionAttrs`, `dateFormats`, `isDateFormat`, `dateLabel`, `dayAndTime`, `formatDateRange`, `formatLongDate`, `fromISODate`, `toISODate`, `firstDayOfWeek`, `dateSuggestions` | `dateMentions.attrsFor`, `.formats`, `.isFormat`, `.label`, `.dayAndTime`, `.formatRange`, `.formatLong`, `.fromISO`, `.toISO`, `.firstDayOfWeek`, `.suggestions` | Members of the `/dates` feature. |
| media | `mediaAttrs`, `mediaAttrsOf`, `mediaFigureAttrs`, `parseMediaAlign`, `parseMediaFigure`, `parseMediaSize`, `parseMediaWidth`, `uploadAttrs`, `isSafeMediaSrc` | `mediaBlock.attrs`, `.attrsOf`, `.figureAttrs`, `.parseAlign`, `.parseFigure`, `.parseSize`, `.parseWidth`, `.uploadAttrs`, `.isSafeSrc` | Members. |
| page | `pageFonts` | `pageAttrs.fonts` | Member. |
| extensions | `undoGrouping`; prosemirror-history's `closeHistory`, `undoDepth`, `redoDepth` | `history.grouping`; `history.isolate(tr)` (prosemirror-history's `closeHistory`), `history.ungrouped(tr)`, `history.skip(tr)`, `history.undoDepth(state)`, `history.redoDepth(state)`; `undo`, `redo` from core | Still prosemirror-history underneath, reached through `history`, so no other package imports it. The suggest mode's record of an IME's text is left to prosemirror-history's own grouping (`history.ungrouped`), which joins it to the composition it starts where; only a grouping's `"join"` (`history.grouping.burst`) still sets prosemirror-history's `composition` meta, there being no public way to join edits apart. |
| core | `setUndoGroup`, `undoGroupOf`, `historyComposition` (internal) | `history`'s own grouping | Grouping is the history's. |
| core | `Effect.define<T>()`, `Effect.define({ map })` | `Effect.define<T>({ name })`, `Effect.define({ name, map })` | A name to debug by, as Wordgard's `Effect.define({ name })`; an effect prints as `Effect:<name>`. |
| core | `ExtensionContext.facet(f)` in any input | `facet.compute(deps, (ctx) => …)`, whose `ctx.facet` reads only `deps` | CodeMirror's `facet.compute`: an input derived from other facets declares them. A facet made `static: true` (node specs, views) refuses one. `enables` takes `(self) => extension` for a facet that computes from itself. |

### Audit rubric 2: commands as members, a 43-name core root

A feature's commands join its parts as members (naming.md R4): `heading.set`, `codeBlock.exit`,
`mediaBlock.setAlign`. Commands stay verbs, readers stay `…Of`. What the registry calls by name
stays top-level (`toggleBold`, `setCodeWrap`, the table line commands, `openCompletion`), and so
does what the Kept table lists. A change command that acts on both kinds of change
(`acceptChange`, `goToChange`) stays top-level in review. `check-commands` lists a feature's command
members too, so the dry-run test and the creator-shape rules still reach them.

| Package | Before | After | Reason |
|---|---|---|---|
| core | `getHTML`, `getText`, `GetHTMLOptions` | `htmlOf`, `textOf`, `HTMLOptions` | R30: a reader is `…Of`. |
| core | `isEditable` | `mode.isEditable` | A member of `mode`, beside `mode.allowDocChange`. |
| core | `combineConfig` | `Facet.combineConfig` | What a config facet's `combine` calls. |
| core | `FacetConfig`, `EffectSpec`, `EffectType` | `Facet.Spec`, `Effect.Spec`, `Effect.Type` | Types in the namespace of the class they describe (C6). |
| core | `ComponentTypes`, `Components`, `NodeComponent`, `MarkComponent`, `nodeComponents`, `markComponents`, `textDirection`, `Direction` (root) | the same, from `@editor-components/core/binding` | For code binding a view layer, not for an app. |
| core | `textDirectionAt` | `textDirection.at` | Member. |
| core/internal | `allowDocChange`, `bookkeeping`, `directEdit`, `isAllowedDocChange`, `isEditorError` | not exported | The first three are `mode.*`; nothing outside core read the other two. |
| extensions | `toggleCallout` | `callout.toggle` | Member. |
| extensions | `setHeading`, `toggleHeading` | `heading.set`, `heading.toggle` | Members. |
| extensions | `setParagraph`, `leaveQuote` | `paragraph.set`, `blockquote.leave` | Members. |
| extensions | `continueList`, `continueOrLeaveList` | `list.continue`, `list.continueOrLeave` | Members. |
| extensions | `toggleToggleList` | `collapsibleList.toggle` | Member. |
| extensions | `isToggleHeading`, `setToggleHeading` | `collapsibleHeading.isActive`, `collapsibleHeading.set` | Members. |
| extensions | `toggleChecked` | `checklist.toggleChecked` | Member. |
| extensions | `setLink`, `removeLink` | `link.set`, `link.remove` | Members. |
| extensions | `isFocusMode`, `setFocusMode`, `toggleFocusMode` | `focusMode.isEnabled`, `.set`, `.toggle` | Members. |
| extensions | `isInvisibleCharacters`, `setInvisibleCharacters`, `toggleInvisibleCharacters` | `invisibleCharacters.isVisible`, `.set`, `.toggle` | Members. |
| extensions | `setTextAlign`, `textAlignOf` | `textAlign.set`, `textAlign.alignmentOf` | Members. |
| extensions | `toggleBackground` | `color.toggleBackground` | Member. The rest of color is the registry's. |
| extensions | `pasteSourceReaders`, `pastedBlockParsers`, `pastedInlineParsers`, `parsersOf` | `clipboard.sourceReaders`, `.blockParsers`, `.inlineParsers`, `.parsersOf` | Members. |
| extensions | `addBlock`, `selectBlockAt`, `deletionRange`, `isFixed` | `blockActions.add`, `.selectAt`, `.deletionRange`, `.isFixed` | Members. The moves and `blockRangeAt` are the registry's. |
| extensions | `insertHardBreak`, `defaultTypographyRules` | not exported; `typography.defaultRules` | Nothing outside the package used them. |
| code-block | `exitCodeBlock`, `codeBlockToParagraph`, `deleteCodeBlock`, `deleteCodeBlockAt`, `indentCode`, `outdentCode`, `newlineKeepingIndent`, `leaveCodeAfterBlankLines`, `leaveCodeAfterFence`, `leaveCodeBelow`, `toggleCodeWrap`, `toggleCodeWrapAt`, `toggleCodeCaption`, `toggleCodeCaptionAt`, `exitCodeCaption`, `openCodeLanguageMenu`, `openCodeLanguageMenuAt`, `closeCodeLanguageMenu` | `codeBlock.exit`, `.toParagraph`, `.delete`, `.deleteAt`, `.indent`, `.outdent`, `.newlineKeepingIndent`, `.leaveAfterBlankLines`, `.leaveAfterFence`, `.leaveBelow`, `.toggleWrap`, `.toggleWrapAt`, `.toggleCaption`, `.toggleCaptionAt`, `.exitCaption`, `.openLanguageMenu`, `.openLanguageMenuAt`, `.closeLanguageMenu` | Members. The setters stay: the registry calls them. |
| media | `insertMedia`, `placeMedia`, `setMediaAttrs`, `setMediaAlign`, `setMediaLink`, `removeMedia`, `removeMediaAt`, `editMediaCaption`, `editMediaCaptionAt`, `toggleMediaCaption`, `openMediaPicker`, `openMediaPickerAt`, `closeMediaPicker`, `uploadMedia`, `replaceMedia`, `retryMediaUpload`, `pasteMediaURL` | `mediaBlock.insert`, `.place`, `.setAttrs`, `.setAlign`, `.setLink`, `.remove`, `.removeAt`, `.editCaption`, `.editCaptionAt`, `.toggleCaption`, `.openPicker`, `.openPickerAt`, `.closePicker`, `.upload`, `.replace`, `.retryUpload`, `.pasteURL` | Members of the layer every media block shares. |
| review | `showReview`, `hideReview`, `undoAcceptChange`, `redoAcceptChange` | `review.show`, `.hide`, `.undoAccept`, `.redoAccept` | Members. |
| review | `proposeEdit`, `blocksReplaced`, `blocksReplacedReasons` | `suggestions.propose`, `.blocksReplaced`, `.blocksReplacedReasons` | Members. |
| composer | `addAttachments`, `convertAttachmentToText`, `removeAttachment`, `retryAttachment`, `canSend`, `attachmentFilesOf`, `uploadProgressOf`, `connectComposer`, `isComposerEmpty`, `isSending`, `sendRefusalOf`, `sendRule`, `trayFocusRequested` | `composer.addAttachments`, `.convertAttachmentToText`, `.removeAttachment`, `.retryAttachment`, `.canSend`, `.attachmentFilesOf`, `.uploadProgressOf`, `.connect`, `.isEmpty`, `.isSending`, `.refusalOf`, `.sendRule`, `.trayFocusRequested` | Members. The named key commands stay (Kept). |
| math | `openMathAt`, `setMathSource`, `mathEditingOf`, `mathOpened`, `insertMathBlock` | `math.openAt`, `.setSource`, `.editingOf`, `.opened`, `.insertBlock` | Members. `insertMathInline` is the registry's. |
| math/react | `MathBlockView`, `MathInlineView` | not exported | Only `math.views` draws with them. |
| columns | `insertColumns`, `placeBeside`, `setColumnWidths`, `wrapInColumns`, `columnWidthsPreviewOf`, `previewColumnWidths` | `columns.insert`, `.placeBeside`, `.setWidths`, `.wrap`, `.widthsPreviewOf`, `.previewWidths` | Members. |
| embed | `insertEmbed`, `insertBookmark`, `convertEmbed`, `setEmbedAttrs` | `embed.insert`, `.insertBookmark`, `.convert`, `.setAttrs` | Members. |
| table | `insertTable`, `exitTable`, `resizeTable`, `toggleTableHeader`, `previewTableResize` | `table.insert`, `.exit`, `.resize`, `.toggleHeader`, `.previewResize` | Members. The line commands are the registry's. |
| find | `openFind`, `openFindWith`, `closeFind`, `replaceMatch`, `replaceAllMatches`, `setFindQuery`, `setFindReplacement` | `find.open`, `.openWith`, `.close`, `.replace`, `.replaceAll`, `.setQuery`, `.setReplacement` | Members. |
| autocomplete | `acceptCompletion`, `acceptCompletionAt`, `closeCompletion`, `highlightCompletion`, `setCompletionList` | `autocompletion.accept`, `.acceptAt`, `.close`, `.highlight`, `.setList` | Members. `openCompletion` and `openCompletionWith` are the registry's. |
| link-popover | `closeLinkPopover`, `closeLinkEditor`, `isLinkEditorOpen`, `previewTargetAt` | `linkPopover.close`, `.closeEditor`, `.isEditorOpen`, `.previewTargetAt` | Members. |
| mentions/dates | `insertDateMention`, `insertToday`, `openDatePickerAt`, `closeDatePicker`, `setMentionDate` | `dateMentions.insert`, `.insertToday`, `.openPickerAt`, `.closePicker`, `.setDate` | Members. |
| page | `setPageAttrs` | `pageAttrs.set` | Member. |

Modules follow concepts: in extensions, each feature's `commands.ts`, feature file and `index.ts`
are one `index.ts` (color keeps its feature and its values apart, and color and toggle-list keep the
entry apart from the feature, so `resolveColor` and `isFolded` bundle alone); code-block's keys and
options join its commands; media/react's three features are one `views.ts`; composer's handlers and
progress join its view. No file's length allowance was raised.

| Measure | Before | After |
|---|---|---|
| Runtime names / entry exports, all packages | 596 / 612 | 457 / 473 |
| core (root, binding, internal) | 103 (49, 13, 41) | 95 (43, 16, 36) |
| extensions | 129 / 135 | 97 / 103 |
| code-block | 28 / 29 | 10 / 11 |
| media | 37 / 40 | 20 / 23 |
| composer | 28 | 15 |
| review | 18 | 11 |
| autocomplete | 15 | 10 |
| link-popover | 13 | 9 |
| find | 13 | 6 |
| math | 13 / 14 | 6 / 7 |
| table | 16 / 17 | 11 / 12 |
| mentions | 15 / 17 | 10 / 12 |
| embed | 10 / 11 | 6 / 7 |
| page | 9 | 8 |
| columns | 8 | 2 |
| Median source file (`packages/*/src`, no tests) | 61 lines, 478 files | 74 lines, 419 files |

### Formats, not products

An entry is named for the clipboard format it reads, and `check-api` no longer excuses a product
name in an entry named for the product: product names are for docs and demos.

| Package | Before | After | Reason |
|---|---|---|---|
| extensions | `notionPaste()` from `/clipboard/notion` | `blockJSON`, a `PasteSourceReader`, from `/clipboard/block-json`: `clipboard.sourceReaders.of(blockJSON)` | A reader of the block-JSON clipboard format, registered through `clipboard.sourceReaders` as any other source's is, and named for the format rather than the app that writes it. |
| extensions | `NotionBlock`, `NotionBlockContext`, `PasteSources.notion`, `source: "notion"` | `JSONBlock`, `JSONBlockContext`, `PasteSources.blockJSON`, `source: "blockJSON"` | The same format, named the same way. |
| registry (`notion-page`) | `resolveExtension(notionPage).schema` from `core/binding` | `createState(notionPage, { content }).doc` | A block uses public API; `/binding` is for code that binds a view to a state. |

### Audit rubric 2: a measure cycle, corrections, facets that follow plugins

| Package | Before | After | Reason |
|---|---|---|---|
| core | (none) | `requestMeasure(view, { key, read, write })`, `requestMeasure.flush(view)`, `MeasureRequest` | CodeMirror's `view.requestMeasure`: each view batches its layout reads before its writes in one frame, so a plugin's `update` and a transaction listener never read layout as the view draws. Find's reveal, the table of contents' scroll, the marquee's edge scroll, the block handle's hover and invisible characters' screen follow measure through it. |
| core | (none) | `correction`, a facet of `(tr, state) => void` | Wordgard's `Correction`: an invariant is kept inside the edit that would break it, as the view dispatches it, never by a repair appended after. Columns' rows, newlines in text and empty closed equations left `appendTransaction`. |
| core | `facet.compute` only | `facet.from(pluginKey, get)` | CodeMirror's `facet.from(field)`: an input that follows a plugin's state from state to state. |
| core/internal | `keptPositions: Facet<(state) => KeptPosition[]>` | `keptPositions: Facet<readonly KeptPosition[]>`, given with `keptPositions.from(key, …)` | A plugin's state read into a facet by hand is what `from` is for. |
| core | `ViewPlugin` destroyed a microtask late | destroyed at once, unless a reconfigure keeps it | prosemirror-view gives a reconfigure the new state before it destroys the plugin views; `view.destroy()` keeps the old one. An identity check tells them apart. |
| columns | `repairRows(state, ranges): Transaction \| null` (internal) | `repairRows(tr, ranges): boolean`, run by `columnsCorrection` | It adds its steps to the edit it corrects. |
| extensions/flat-list | `outdentList` returned true at the top of its lists | declines (`false`) | Shift-Tab passes to what is bound after it: `blockKeys` keeps focus at the lowest precedence. |
| core | a part given twice was taken once only when it was the same part | the same object or function given to one facet twice is one input too | CodeMirror's dedupe by identity: `union(basicSetup(), color())` threw `Two different values for "color"`. Every feature now gives the same specs, plugins and keymaps each time it is called with the same options (module-level values, or `sameFor` in `core/internal` where options change them); two different specs under one name still throw. |
| react | under a `<ProseMirror>` of the app's own, `useCompartment` dispatched its swap from a layout effect | it dispatches in a microtask after React commits | An owner's dispatch (react-prosemirror's) renders with `flushSync`, which React refuses mid-commit: /examples/message-composer/ warned twice. |
| extensions/history | every grouping but `nearby` numbered its runs in the `composition` meta | only a grouping that joins (`burst`, or your own) | The meta is borrowed only where prosemirror-history has no other way to join distant edits; `docs/upstream/prosemirror-history-join.md` drafts one. |

## Kept

| Package | Name | Reason |
|---|---|---|
| core | `keptPositions` | A facet collaboration and comments add to; renaming gained nothing. |
| core | `markdownSlice` | The registry's AI edit and AI chat items build slices with it. |
| core | `isDOMElement`, `isDOMNode` | A dozen packages use them, and the conventions document them for cross-realm checks. |
| core | `leafText`, `randomId` | Used across packages (block ids, composer, media, review); small and stable. |
| math | `closeMath`, `closeMathTo(exit)` | A command with no arguments is a value, and a creator always takes one (`check-commands`). |
| markdown | `Token`, `StateCore`, `MarkdownSerializer`, `MarkdownSerializerState` | Type-only exports that rule authors need. |
| mentions | `dateValueOf` | The reader of a date mention, as `mentions.attrsOf` is of the others. |
| mermaid | `renderMermaid` | Draws a diagram without React, for servers and exports. |
| react | `shallowEqual` | It is `useEditorState`'s `equal` argument. |
| extensions/toggle-list | `toggleToggleList` | `toggle` plus the node `toggle_list`, as `toggleBulletList` is; `toggleToggle` would read as folding (`toggleFold`), and core's `toggleBlockType` doesn't wrap lists. |
| extensions | `changedNodes`, `formatFileSize` | Mentions, media and composer use them. |
| collaboration | `collaboratorsOf`, `yjsPositions` | Documented in the README: the reader of who is here, and positions under y-prosemirror. |
| composer | `recallPreviousMessage`, `recallNextMessage` | Named commands a host rebinds, as `editLastMessage` is. |
| table | `TableDragProps` | What `getDragProps`/`getMoveProps` return, not a part's props. |
| mermaid/react | `MermaidPreview` | A whole view given to `defineCodeBlockViews({ preview })`, kept beside the node views. |
| autocomplete/react | `CompletionGroup` | A type of the hook's result, not a part. |
| media, react, toc, mentions, math, embed | node views, `Editor.Content` | Not `render`: ProseMirror owns their elements. |

### shadcn round 2: parts as shadcn/ui writes them

Every registry part is written as shadcn/ui writes its own: it takes its element's props, `className`
merged with `cn` and the rest passed on, and its element has `data-slot="<item>-<part>"`
(`check-registry-parts`). The floating parts the editor anchors are the user's own shadcn/ui Content
parts, as the round before put their roots, triggers and rows on them; the Installation page asks
those parts to forward `anchor`, as shadcn/ui's Combobox does, and the install check applies it to the
parts the CLI writes.

| Package | Before | After | Reason |
|---|---|---|---|
| registry | 64 of 117 exported parts took neither `className` nor the rest of their element's props (`MarkButtons({ marks })`, `LinkButton({ onLink })`, `MenuRow`, `EnterHint`, `CodeHeaderCopy`) | each takes `React.ComponentProps<…>` of what it draws; a part that drew a fragment draws a `display: contents` group | A part is restyled and given handlers and ARIA the way every shadcn/ui part is. |
| registry | `data-slot`s missing (`page-editor`, `color-menu`, `toolbar-buttons`, `paste-menu`, `message`) or unprefixed (`shortcut`, `sent-files`, `menu-separator`, `composer-send`, `comment`, `model-option`) | every part's element named `<item>-<part>` (`autocomplete-row-shortcut`, `chat-thread-files`, `autocomplete-menu-separator`, `message-composer-send`, `comment-threads-comment`, `model-menu-option`); a headless package's slot kept where its CSS selects it (`code-copy`, `toc-list`) | One name for a part in CSS, tests and devtools, as `dropdown-menu-item`. |
| registry | Editor Menu, Autocomplete Menu, Link Popover, Find, Math, Media Controls (toolbar, picker), Emoji Picker, Table and Column Controls, Editor Tooltip, Comment Popover, Date Picker, the page header's pickers, a file's Rename, an image's Alt text: Base UI's `Portal` and `Positioner` in the item's file | the user's `DropdownMenuContent`, `PopoverContent` or `TooltipContent`, given `anchor`, `collisionAvoidance`, `collisionBoundary`, `collisionPadding`, `sticky` and the editor's portal `container`, and `dir` on the popup | A restyled or re-animated Content reaches the editor's menus too. The editor's look overrides the part's through `cn` with classes tailwind-merge resolves (`rounded-(--editor-menu-radius)`, `shadow-(--editor-menu-shadow)`, `animate-none!`). |
| shadcn/ui parts | `PopoverContent`, `DropdownMenuContent`, `TooltipContent` forward `side`, `sideOffset`, `align`, `alignOffset` | also `anchor`, `collisionAvoidance`, `collisionBoundary`, `collisionPadding`, `sticky` and the portal's `container` (Installation, "Your shadcn parts") | shadcn/ui's Content parts open against their trigger; the editor's open against the selection, and keep its tokens. |
| registry | `AutocompleteMenu.Positioner`, `AutocompleteMenuPositionerProps` | `AutocompleteMenu.Content`, `AutocompleteMenuContentProps` | It renders your `PopoverContent`, and is named as shadcn/ui names that part. |
| registry | `EditorTooltip`'s own arrow | your `TooltipContent`'s arrow, drawn by the `--editor-tooltip-arrow-*` tokens | One arrow, the user's. |
| react (tokens) | (none) | `--editor-button-hover`, `--editor-button-press`, `--editor-button-icon-size` | The recipes' icon buttons are the user's ghost `Button`; these hold their measured hover, press and icon size. |
| react | (none) | a floating part's positioner follows its popup's `dir` (`:where([data-side]:has(> [dir]))`) | The popup carries the text's direction now that the positioner is the user's. |
| registry | `SentFilesLook.className`; `CommentPopoverProps.align`, `.sideOffset`; `LinkPreviewProps.className` | `SentFilesLook.itemClassName`; the popup's own props | A part's `className` is its root's. |
| site | `@/components/ui/dropdown-menu` and `tooltip` were docs-ui's chrome parts | the demo's shadcn/ui parts, as for `popover` | The registry's demos on the site open against the editor's anchors, which only parts that forward `anchor` do. |
| docs | item pages: Installation, Usage, Anatomy, then sections | Installation (Command, Manual, Headless), Usage, Composition, Examples, API Reference with every part's props | As shadcn/ui's component pages. |

### shadcn round 3: stock parts, one version source

`shadcn add` type-checks and builds against the parts `shadcn init --base base` writes, untouched:
the floating parts compose Base UI's positioner themselves, as shadcn/ui's Combobox does, instead
of asking the user's Content parts to forward it. This replaces round 2's "Your shadcn parts" step.

| Package | Before | After | Reason |
|---|---|---|---|
| registry | the floating parts were your `PopoverContent`, `DropdownMenuContent`, `TooltipContent`, which you edited to forward `anchor`, the collision props and `container` | `@editor/editor-popover` (`EditorPopoverContent`, `EditorPlacementProps`): Base UI's `Popover.Portal`, `Positioner` and `Popup` inside your `Popover`; `EditorMenuContent` and `EditorTooltip` compose Menu's and Tooltip's the same way, with their own arrow | A stock shadcn/ui project gave 18 type errors on `add @editor/page-editor`. |
| registry | `EditorTooltip` read `--editor-tooltip-delay` and `--editor-tooltip-side` with `getComputedStyle` | `EditorTooltipProvider({ side, ...TooltipProvider })`; `EditorTooltip`'s `side` and `delay` props | A delay is behaviour, given as shadcn/ui's `TooltipProvider` gives it, not read from CSS. |
| registry | menu placement and the link popover read `--editor-menu-*` and `--editor-link-popover-*` offsets in script; the link popover centred under the link | margins on the popup by `data-side` (`menuGap`, `--editor-menu-trigger-gap`, `--editor-menu-trigger-shift`); the link popover aligned to the link's start edge | No token read at run time; Notion aligns it to the start. |
| react (tokens) | `--editor-tooltip-delay`, `--editor-tooltip-side`, `--editor-link-popover-align` | removed; `--editor-link-popover-offset` defaults to `6px` | Behaviour moved to props. |
| registry | English labels in items ("Turn into", "Copy link", …) | through `usePhrase()`, so a phrase record translates a page editor | The German e2e opens the block menu and finds no English. |
| site | the demos' `dropdown-menu` and `tooltip` were the demo's, edited to forward `anchor` | docs-ui's own again | The registry needs no edited parts. |
| registry build | (none) | fails unless every `@editor-components/*` package has one version, which the items pin | `shadcn add` installs a set built together. |
| registry | `@editor/editor-icons` a `registry:ui` item at `components/ui/editor-icons.tsx`, with a docs page | a `registry:lib` item at `lib/editor-icons.tsx`, added with the items that draw icons; Styling's Icons section says how to swap the set | shadcn/ui documents no icon module as a component; like `lib/utils`, it is plumbing with one file to edit. |

### Marijn round 3: commands and readers as feature members

A feature's commands, readers and effects are members of the feature, as `heading.set` already was:
460 runtime names became 342 (`count-exports`). Only the top-level names went; each value is the
same object under its member, and a `Command.define` keeps its `name` (`keysOf` reports it).
`resolveColor` stays top-level: `toc` reads it without bringing in the color feature
(`check-markdown-free`). A react entry's feature (`table` from `/react`) doesn't carry the root's
members; import the root's under another name (`table as tables`), as before.

| Package | Before | After | Reason |
|---|---|---|---|
| extensions/bold | `toggleBold` | `bold.toggle` | Members of `bold`: one import, and autocompletion lists what the feature does. |
| extensions/italic | `toggleItalic` | `italic.toggle` | Members of `italic`: one import, and autocompletion lists what the feature does. |
| extensions/code | `toggleCode` | `code.toggle` | Members of `code`: one import, and autocompletion lists what the feature does. |
| extensions/strike | `toggleStrike` | `strike.toggle` | Members of `strike`: one import, and autocompletion lists what the feature does. |
| extensions/subscript | `toggleSubscript` | `subscript.toggle` | Members of `subscript`: one import, and autocompletion lists what the feature does. |
| extensions/superscript | `toggleSuperscript` | `superscript.toggle` | Members of `superscript`: one import, and autocompletion lists what the feature does. |
| extensions/underline | `toggleUnderline` | `underline.toggle` | Members of `underline`: one import, and autocompletion lists what the feature does. |
| extensions/blockquote | `toggleBlockquote` | `blockquote.toggle` | Members of `blockquote`: one import, and autocompletion lists what the feature does. |
| extensions/horizontal-rule | `insertHorizontalRule` | `horizontalRule.insert` | Members of `horizontalRule`: one import, and autocompletion lists what the feature does. |
| extensions/list | `toggleBulletList`, `toggleOrderedList` | `list.toggleBullet`, `list.toggleOrdered` | Members of `list`: one import, and autocompletion lists what the feature does. |
| extensions/checklist | `setChecklist` | `checklist.set` | Members of `checklist`: one import, and autocompletion lists what the feature does. |
| extensions/block-width | `blockWidthOf`, `setBlockWidth` | `blockWidth.widthOf`, `blockWidth.set` | Members of `blockWidth`: one import, and autocompletion lists what the feature does. |
| extensions/block-actions | `deleteBlock`, `duplicateBlock`, `moveBlockUp`, `moveBlockDown`, `moveBlocksOut`, `blocksMovedOut`, `blockRangeAt`, `blockRangeOf` | `blockActions.remove`, `blockActions.duplicate`, `blockActions.moveUp`, `blockActions.moveDown`, `blockActions.moveOut`, `blockActions.movedOut`, `blockActions.rangeAt`, `blockActions.rangeOf` | Members of `blockActions`: one import, and autocompletion lists what the feature does. |
| extensions/color | `setColor`, `setBackground`, `setBlockColor`, `toggleHighlight`, `applyLastColor`, `rememberColor`, `colorOf`, `backgroundOf`, `blockColorOf`, `recentColorsOf`, `matchPalette`, `paletteCSS`, `paletteLabel` | `color.set`, `color.setBackground`, `color.setBlock`, `color.toggleHighlight`, `color.applyLast`, `color.remember`, `color.textColorOf`, `color.backgroundOf`, `color.blockOf`, `color.recentOf`, `color.matchPalette`, `color.paletteCSS`, `color.paletteLabel` | Members of `color`: one import, and autocompletion lists what the feature does. |
| extensions/link | `linkAt`, `pasteLinkAs`, `pasteLinkChoice`, `pasteLinkChoicesOf`, `pastedLinkOf` | `link.at`, `link.pasteAs`, `link.pasteChoice`, `link.pasteChoicesOf`, `link.pastedOf` | Members of `link`: one import, and autocompletion lists what the feature does. |
| composer | `attachmentsOf`, `cancelEdit`, `editLastMessage`, `focusAttachments`, `newLine`, `recallNextMessage`, `recallPreviousMessage`, `sendMessage`, `stopReply` | `composer.attachmentsOf`, `composer.cancelEdit`, `composer.editLast`, `composer.focusAttachments`, `composer.newLine`, `composer.recallNext`, `composer.recallPrevious`, `composer.send`, `composer.stopReply` | Members of `composer`: one import, and autocompletion lists what the feature does. |
| comments | `addComment`, `removeComment`, `setActiveComment`, `setComments`, `commentsAt` | `comments.add`, `comments.remove`, `comments.setActive`, `comments.set`, `comments.at` | Members of `comments`: one import, and autocompletion lists what the feature does. |
| review | `acceptAllChanges`, `acceptChange`, `rejectChange`, `rejectAllChanges`, `changesOf`, `currentChangeOf`, `goToChange`, `selectChange` | `review.acceptAll`, `review.accept`, `review.reject`, `review.rejectAll`, `review.changesOf`, `review.currentChangeOf`, `review.goTo`, `review.select` | Members of `review`: one import, and autocompletion lists what the feature does. |
| table | `appendTableLine`, `clearTableLine`, `deleteTableLine`, `duplicateTableLine`, `insertTableLine`, `moveTableLine`, `selectTableLine` | `table.appendLine`, `table.clearLine`, `table.deleteLine`, `table.duplicateLine`, `table.insertLine`, `table.moveLine`, `table.selectLine` | Members of `table`: one import, and autocompletion lists what the feature does. |
| toc | `headingPosOf`, `headingsOf`, `insertTableOfContents`, `isHeading`, `scrollToHeading`, `setTableOfContentsColor` | `tableOfContents.headingPosOf`, `tableOfContents.headingsOf`, `tableOfContents.insert`, `tableOfContents.isHeading`, `tableOfContents.scrollTo`, `tableOfContents.setColor` | Members of `tableOfContents`: one import, and autocompletion lists what the feature does. |
| mermaid | `codePreviewOf`, `diagramSize`, `diagramZoom`, `downloadDiagram`, `setCodePreview`, `zoomDiagram` | `mermaid.codePreviewOf`, `mermaid.diagramSize`, `mermaid.diagramZoom`, `mermaid.download`, `mermaid.setCodePreview`, `mermaid.zoom` | Members of `mermaid`: one import, and autocompletion lists what the feature does. |
| find | `findNext`, `findPrev` | `find.next`, `find.prev` | Members of `find`: one import, and autocompletion lists what the feature does. |
| block-handle | `closeBlockMenu`, `dragBlock`, `hideBlockHandle`, `openBlockMenu`, `openBlockMenuAtPointer`, `blockHoverOf` | `blockHandle.closeMenu`, `blockHandle.drag`, `blockHandle.hide`, `blockHandle.openMenu`, `blockHandle.openMenuAtPointer`, `blockHandle.hoverOf` | Members of `blockHandle`: one import, and autocompletion lists what the feature does. |
| block-ids | `blockIdAt`, `blockIdOf`, `findBlock` | `blockIds.at`, `blockIds.idOf`, `blockIds.find` | Members of `blockIds`: one import, and autocompletion lists what the feature does. |
| character-count | `countText`, `selectionCountOf` | `characterCount.countText`, `characterCount.selectionOf` | Members of `characterCount`: one import, and autocompletion lists what the feature does. |
| code-block | `indentCodeLines`, `setCodeBlock`, `setCodeCaption`, `setCodeLanguage`, `setCodeWrap` | `codeBlock.indentLines`, `codeBlock.set`, `codeBlock.setCaption`, `codeBlock.setLanguage`, `codeBlock.setWrap` | Members of `codeBlock`: one import, and autocompletion lists what the feature does. |
| autocomplete | `openCompletion`, `openCompletionWith` | `autocompletion.open`, `autocompletion.openWith` | Members of `autocompletion`: one import, and autocompletion lists what the feature does. |
| link-popover | `editLink`, `openLinkEditor`, `linkEditorOf`, `linkEditorHost` | `linkPopover.edit`, `linkPopover.openEditor`, `linkPopover.editorOf`, `linkPopover.editorHost` | Members of `linkPopover`: one import, and autocompletion lists what the feature does. |
| math | `closeMath`, `closeMathTo`, `insertMathInline` | `math.close`, `math.closeTo`, `math.insertInline` | Members of `math`: one import, and autocompletion lists what the feature does. |
| media | `insertImageInline` | `image.insertInline` | Members of `image`: one import, and autocompletion lists what the feature does. |
| mentions | `insertMention`, `unmentionBackward` | `mentions.insert`, `mentions.unmentionBackward` | Members of `mentions`: one import, and autocompletion lists what the feature does. |
| mentions/dates | `datePickerOf`, `dateValueOf`, `mentionLocaleOf` | `dateMentions.pickerOf`, `dateMentions.dateOf`, `dateMentions.localeOf` | Members of `dateMentions`: one import, and autocompletion lists what the feature does. |
| emoji | `insertEmoji` | `emoji.insert` | Members of `emoji`: one import, and autocompletion lists what the feature does. |
| toolbar | `closeBubbleMenu`, `focusToolbar`, `toolbarFocusRequested` | `bubbleMenu.close`, `bubbleMenu.focus`, `bubbleMenu.focusRequested` | Members of `bubbleMenu`: one import, and autocompletion lists what the feature does. |

### Marijn round 3: primitives, names and corrections (audit rubric 3)

| Package | Before | After | Reason |
|---|---|---|---|
| core | `compartment.reconfigure(extension): Command` | `compartment.reconfigure(extension): Effect<unknown>`; dispatch it with `Effect.add(tr, …)` in any transaction | CodeMirror's `compartment.reconfigure` is an effect, so it rides in a transaction that edits too. In a state without the compartment it does nothing, as CodeMirror's. |
| core | `Facet.define(spec?)`, `name` optional (`facet${n}`) | `Facet.define(spec)`, `name` required | Every facet names its inputs in errors and `toString` (naming.md R11). |
| core | `ViewPlugin.define(create)` | `ViewPlugin.define(name, create)` | Named as every other primitive is; `toString` shows it. |
| core | `command.handler(h)`, `command.keyHandler(h)` | `command.handlers.of(h)`, `command.keyHandlers.of(h)` | One way into a facet. |
| core | `EffectSpec`, `EffectType`, `FacetConfig` declared top-level beside the namespace aliases | `Effect.Spec`, `Effect.Type`, `Facet.Spec` declared in the namespaces | Spec types live under their primitive (C6, R8). |
| core | `htmlOf`, `textOf`, `HTMLOptions` from the root | from `@editor-components/core/serialize` | Writing a document out is its own module, with the DOM-less document it writes HTML through; the root keeps state and content in. |
| core | corrections ran only in a view's dispatch | also on `state.apply(tr)`: a transaction built without the dispatch is corrected by one appended to it, in the same undo event | A test, a server or a headless transform can't break an invariant the editor keeps (C1). |
| core/internal | `remoteTransactions`, `historyTransactions` | `remoteTransaction`, `historyTransaction` | A facet is named for one of its inputs. |
| review | `suggestionIds` | `suggestionId` | Same. |
| autocomplete | `completionSource`'s name `"completionSources"` | `"completionSource"` | The name is the facet's own. So are `sendRule`, `embedProvider`, `pasteLinkChoice` and `blockType`. |
| extensions/block-types | `blockType.of({ isActive })` | `blockType.of({ active })` | As naming.md says: a field is named for what it is, the predicate prefix is for functions. |

### shadcn round 4: shadcn's variables, a small token set

| Package | Before | After | Reason |
|---|---|---|---|
| react (tokens) | 777 `--editor-*` tokens (380 with defaults, 84 nested fallbacks): colors, borders, radii, shadows, motion and every part's sizes | 65: type, spacing, icon sizes, the selection tint, menu and toolbar sizes, page and table measures, code's colors, and the values parts set as they run | Colors, borders, corners and shadows are shadcn's variables (`--background`, `--popover`, `--accent`, `--border`, `--ring`, `--radius`, `--muted-foreground`), read directly, so the editor takes the app's shadcn theme with nothing to map. A size is fixed in the part's classes unless a theme needs to set it. |
| react (styles) | `styles/{notion,linear,slack,claude,chatgpt}.css` in `@editor-components/react` | each in its registry block (`notion-page`, `linear-issue`, `slack-composer`, `claude-composer`, `chatgpt-composer`), installed with it | The package ships the neutral default only; a product look is the block's own CSS, written as rules over the parts' `data-slot` and `cn-*` hooks. |

### Marijn round 4: one module per concept

No public name or import path changed: the moves merge a feature's schema, commands, keys, plugin
and helpers into one module, as CodeMirror and Wordgard group them (C7). Source files went from 420
to 266; the median from 73 to 113 lines (core 93 → 203, extensions 75 → 96). The API snapshots
changed only in how the declaration bundler prints equal types (`typeof isSafeURL` written out). Six
names that tests reach now sit in a feature's entry, marked `@internal`: `clipboardText`,
`normalizePastedHTML` and `COPIED_FROM` (`/clipboard`), `blockJSONToHTML` (`/clipboard/block-json`),
`outdentList` (`/flat-list`) and `insertHardBreak` (`/hard-break`).

#### Considered

- **Extensions' one entry per small feature.** Thirty features are under 150 lines (`/bold` 63,
  `/doc` 8, `/gap-cursor` 14), each its own import path, so the package's median stays near 100.
  Entries by concept (`/marks` for bold, italic, strike, underline, code, sub- and superscript)
  would put it near 200, but every one of those paths is in the docs and the registry.
- **Helpers kept beside their features.** `color/values.ts`, `toggle-list/fold.ts`,
  `block-types/turn-into.ts` with `utils/text-block.ts`, markdown's `rules.ts` apart from its
  `syntax.ts`, media's per-type schema files and collaboration's `automerge-positions.ts` stay
  their own modules. Merged, a feature's top-level statements would ride in every bundle that
  imports the helper (`check-markdown-free`), or the entry would export internals.
- **The six `@internal` names.** Tests could reach them through their features
  (`clipboard.text`, `flatList.outdent`), but that adds public members. `count-exports` now skips
  `@internal` (Marijn round 5).
- **A core `announce`.** Done in Marijn round 5.
- **File-wide lint exemptions.** `check-helpers` exempts whole files, so `react/src/hooks.ts` may now
  call `useLayoutEffect` anywhere in it, and `code-block.ts` and `table-of-contents.ts` may probe
  attributes by name. Scoping an exemption to one function would keep the rule as tight as before.
- **Mermaid's download timer.** Done in Marijn round 5: the editor's plugin view owns the URL.

### shadcn round 5: neutral guides, a look by id, the selection from the theme

| Package | Before | After | Reason |
|---|---|---|---|
| registry (`style-portal`) | `StylePortal({ style, palette })`, the demos passing product names | `StylePortal({ look, palette })`: any id a stylesheet of the app's scopes (`.style-<look>`, `[data-style=<look>]`); each recipe block passes its own | The item names no product, and `look` is the glossary's word; `style` read as React's `style` prop. Product ids live only in the recipes and the Gallery. |
| react (tokens) | `--editor-selected`: `color-mix(in srgb, AccentColor 16%, transparent)`; the drop line and drop cursor `AccentColor` at 45% | `--editor-selected`: `--primary`'s hue at 16%, blue where `--primary` is gray (chroma under 0.03, as the Neutral, Stone and Zinc bases); the drop line and cursor read it at three times its alpha | The selection follows the app's theme, and one token sets both. `AccentColor` was the system's, not the theme's. |
| autocomplete | the empty query's hint (`placeholder`) shown wherever the query is empty, in English | shown only while nothing but whitespace follows it in the block, and translated by `phrases` | `/` typed before text showed "Type to search" glued to it. |
| docs | four guides wrapped in product looks (`StylePortal`, `style-notion`, measured `[Npx]` values) | the neutral default, which works when copied into a stock shadcn/ui app; the recipes stay second | Product names appear only in the Gallery and the recipes (`docs/style-guide.md`). |
| registry (classes) | 92 arbitrary pixel values outside the recipes' blocks, and hooks that set nothing | Tailwind's scale; `check-registry-parts` fails a pixel value outside `registry/blocks/` | The classes read as written for shadcn/ui, not measured. |

### Marijn round 5: singular facets, no `/internal`, an owned live region

| Package | Before | After | Reason |
|---|---|---|---|
| core | `plugins`, `keptPositions`, `blockMarks` | `plugin`, `keptPosition`, `blockMark` | A facet is named for one input (naming R12), as CodeMirror's `EditorView.decorations` is not and Wordgard's `editorPlugin` is. Plural only for a record keyed by name (`nodeSpecs`, `markSpecs`, `nodeViews`, `nodeComponents`, `markComponents`, `phrases`). |
| extensions (clipboard) | `pasteSourceReaders`, `pastedBlockParsers`, `pastedInlineParsers`; `clipboard.sourceReaders` and the parser members | `clipboard.sourceReader`, `clipboard.blockParser`, `clipboard.inlineParser` (`PasteSourceReaderFacet`, `PastedBlockParserFacet`, `PastedInlineParserFacet`) | Same rule. |
| extensions (commands) | `command.handlers`, `command.keyHandlers` | `command.handler`, `command.keyHandler` | Same rule. |
| extensions (block width), media, autocomplete, character count, emoji | `widthTypes`, `mediaBlocks`, `appUpload`, `config`, `limitsFacet`, `completionOptions` | `blockWidthFacet` ("blockWidth"), `mediaBlockFacet` ("mediaBlock"), `mediaUploadFacet`, `autocompleteConfig`, `characterCountFacet`, `emojiCompletionConfig` | Each facet's name is its binding's, singular; the `Facet` suffix only where the extension function has the bare name. `check-api` now fails a facet named otherwise. |
| core | `@editor-components/core/internal`, 37 names | gone. To `/binding`, documented for binding authors: `historyTransaction`, `isUndoRedo`, `keptPosition` (`KeptPosition`), `positionFinder`, `remoteEffect`, `remoteTransaction`, `keepsBlockMarks`. The rest are root exports marked `/** @internal */` and left out of the published types (`stripInternal`): `changedMapping`, `changedRanges`, `effectsIn`, `imeCompositionOf`, `isDirectEdit`, `mapPos`, `mapPosOrNull`, `positionFinderOf`, `skipHistory`, `skipsHistory`, `ArrowDirection`, `arrowIsForward`, `directionOf`, `isComposing`, `isComposingKey`, `isDOMElement`, `isDOMNode`, `watchCompositions`, `addAttrs`, `sameFor`, `blockMark`, `isInCode`, `leafText`, `pasteOneLine`, `randomId`, `textSlice`, `translate`, `EditorErrorOptions`, `editorError`, `logWarning`, `ariaKeyShortcuts`, `insertParagraph`, `InsertParagraphOptions` | CodeMirror publishes no internals. The workspace still imports them from the root; the other packages build their types against core's unstripped `.types`, and `check-exports` fails a published `.d.ts` that imports a name core's published types lack. |
| react | `isComposingKey`, `ariaKeyShortcuts` re-exported from core's internals | declared in `react/src/field-keys.ts` with their own types | They are public in react; core's are not. |
| core | live regions in autocomplete, block selection and find | `announce`, an effect (`announce.of("3 results")`) the view says from one `role="status"` region it owns (`data-slot="editor-announcer"`); an empty text clears it | CodeMirror's `EditorView.announce`. The three regions are gone. |
| mermaid | `mermaid.download(svg, options)`, its object URL revoked by a timer | `mermaid.download(view, svg, options)`; the editor's plugin view keeps the last URL and revokes it on the next download or on `destroy` | Everything that lives past a call belongs to something that cleans it up. |
| extensions (history) | grouping joined edits by setting prosemirror-history's `"composition"` meta | `history.join(tr)`, a documented effect (`historyJoin`) the history plugin reads, beside `history.isolate(tr)` | Upstream's meta means IME composition; reusing it would break when upstream changes what it does. |
| test-utils | `setup(extension, html \| tagged)` | also `setup(extension, ({ doc, p }) => doc(p("one<a>")))`, the same for `stateOf` and `collabPeers`; `docOf`; `Builders` types the common marks; `table`, `tr`, `td`, `th` short names as prosemirror-tables' tests | Tests build documents, not HTML. |

Checks: `count-exports` skips `@internal` names, `check-length --stats` prints the median without
one-extension entry files (rubric C7), `check-api` checks facet names, and `check-exports` checks
the published types' cross-package imports.

#### Kept

- **One import path per extension** (`/bold`, `/gap-cursor`): they tree-shake, and they are what
  people expect from Tiptap. The rubric's C7 median leaves those files out.

### Freeze round: the last names, named shortcuts, an owned undo grouping

| Package | Before | After | Reason |
|---|---|---|---|
| markdown | `markdownRules` | `markdownRule` | One rule per input, so singular (naming R12). `RECORD_FACETS` no longer lists it. |
| core | `ResolvedExtension`, `ResolveExtensionOptions` in the root | in `@editor-components/core/binding`, beside `resolveExtension` | One entry for the function and its types. `/binding` is the one the ProseMirror guide already imports `dispatchTransaction` from, so the path without React stays one import line. |
| extensions (heading) | `heading.toggle({ level })` returned a plain command; ⌘⌥1… a plain keymap | the same call returns one `Command.Named` per level (`toggleHeading1`…), whose keys `.keys()` moves | Every shortcut is a named command (api-conventions, Commands), so `heading.toggle({ level: 4 }).keys([])` frees ⌘⌥4. |
| extensions (paragraph) | `paragraph.set`, a plain command; ⌘⌥0 a plain keymap | `paragraph.set`, a named command (`setParagraph`) | Same rule. |
| extensions (flat-list) | `toggleList({ kind })`, a free export; ⌘⇧8 and ⌘⇧7 a plain keymap | `flatList.toggle({ kind })`, one named command per kind | Commands are members (R4), and the keys move with `.keys()`. |
| find | `find.open`, `find.next`, `find.prev`, `find.close` plain commands; ⌘F, ⌘G, ⇧⌘G and Escape a plain keymap | named commands (`openFind`, `findNext`, `findPrev`, `closeFind`) | Same rule. |
| block-selection | Escape, ⌘A, ↑, ↓, ⇧↑, ⇧↓ in plain keymaps | `blockSelection.toggle`, `.selectAll`, `.moveUp`, `.moveDown`, `.extendUp`, `.extendDown`, named commands | Accessibility says every key in its tables runs a named command. |
| extensions (block types) | `BlockType.keys`, a string beside the binding | also `BlockType.command`; `blockTypesOf` gives `keys` as the command is bound in that editor | A menu shows a rebinding, not the default. |
| extensions (history) | `history.join` handed prosemirror-history a transaction whose `getMeta` pretended to be `"appendedTransaction"` | prosemirror-history records its events; a plugin of ours groups them into undo steps, and an undo takes a step's events in one transaction | No upstream meta is faked. `docs/upstream/prosemirror-history-join.md` stays the proposal for doing it upstream. |
| core | `Facet.Spec` without `compare`; `compute` from facets only | `compare(a, b)`; `compute` takes plugin keys among its deps (`ctx.plugin(key)`), and then follows that plugin's state as `from` does | CodeMirror's `compare` and `compute([field])`. Both additive. |

Module shape (C7): core and extensions have 30 files, median 203 lines (31 files, 170 before); all
packages 221 files, median 136 (225, 130). The Text block type and the title helpers live in
`block-types`; `useCompletionList` joins `useAutocomplete`, the emoji hooks join `EmojiPicker`, and
`table.views` the preview it draws. Core's shared names are `@internal` at
their declarations as well as on the root's export statements, which the types' bundler needs: 65
tags in src, 31 before.

#### Kept

- **Hooks beside a part namespace** (`use-find.ts` beside `parts.tsx`): `export * as Find from
  "./parts"` takes every export of its module, so a hook merged in would become `Find.useFind`.
- **`diagnostic-codes.ts`**: `check-diagnostics --write` writes it.
- **`color/color.ts`, `toggle-list/toggle-list.ts`**: other packages import `resolveColor` and
  `isFolded` from those entries without the features (`check-markdown-free`).
- **Block handle's ⌘⌃L** (copy a link to the block): bound by the registry's block menu, not a
  package, so it is the app's keymap.

### Freeze round 3: a thin history, CodeMirror's primitives, the last renames

Three Marijn audits (naming, implementation, organization) and audit rubric 6. Every rename is a rule
in `scripts/rename/freeze.ts`, run over packages, the registry, demos, docs, MDX and `api.ts`
together; `--check` lists what it would still change.

| Package | Before | After | Reason |
|---|---|---|---|
| extensions (history) | 271 lines: an undo grouping of our own over prosemirror-history (`history.grouping`, `burst`, `history.join`, `history.ungrouped`, `UndoGrouping`, a regrouping plugin) | 114 lines: `history({ depth, newGroupDelay, split })`, `history.isolate` (`closeHistory`), `history.skip`, `history.undoDepth`, `history.redoDepth`; `split` takes `history.split.typing` or `history.split.word`; core's `undo` and `redo` filled in | prosemirror-history groups; `split` closes its event before a change it picks. Joining edits apart has no public hook, so it is a proposal (`docs/upstream/prosemirror-history-join.md`, CodeMirror's `joinToEvent`), not ours. The suggest mode's record of an IME's text carries the view's `composition` meta, as the view would. |
| core | `Effect`, `Effect.Spec`, `Effect.Type` | `StateEffect`, `StateEffect.Spec`, `StateEffect.Type` | CodeMirror's word; `Effect` read as React's `useEffect` beside `useCommandEffect`. |
| core | `facetValue(state, facet)`; `ExtensionContext.facet` and `.plugin` in every context; `Dependency`, `ComputeContext`, `Filled`, `CombinedConfig` in the root | `facet.get(state)`; `Facet.ComputeContext` (only in `compute`), `Facet.Dependency`, `Facet.Filled`, `Facet.CombinedConfig` | CodeMirror's `state.facet(f)` is a method; a facet reads itself. `Dependency` stays public because `compute(deps)` takes it. |
| core | `setMode`, `modeOf`'s neighbours `directEdit`, `bookkeeping`, `allowDocChange`, `isEditable` | `mode.set`, `mode.markDirect`, `mode.markBookkeeping`, `mode.allowDocChange`, `mode.isEditable` | Members of the feature (R4). |
| core | `Compartment.define(name?)`; `ViewPlugin.define(name, create)`, used through `plugin.of(new Plugin({ view: p.view }))`; `Command.Options`, `Command.Named.keymap`; `TransactionUpdate.gap` | `Compartment.define(name)`; `ViewPlugin.define(create, { name })`, an `Extension` itself; `Command.Spec`, `Command.Named.keyBinding`; `TransactionUpdate.untracked` | CodeMirror's `ViewPlugin` is an extension, and every `define` takes its spec last with a name (R7, R11). |
| core | the suggest mode's guard and collaboration's history marking ran only in our dispatch | they run in `state.apply` as ProseMirror's `filterTransaction`, and corrections append | They hold without a view: in a test, on a server, in `EditorState.apply`. An appender of a third party is refused in the suggest mode unless it marks `mode.allowDocChange`. `dispatchFilter` still ran only in a view until audit rubric 8, which removed it. |
| core (`/binding`) | `copyMeta` copied every meta through a private cast of `tr.meta` | it copies the metas ProseMirror and the view define (`addToHistory`, `closeHistory$`, `composition`, `paste`, `pointer`, `uiEvent`) | No private field. A meta of your own is not copied; carry it with an effect. |
| core | `changedRanges` worked out again in each `appendTransaction`; marks compared by `JSON.stringify` | once per transaction, cached; `Mark.sameSet` | The keystroke path. |
| collaboration | `yjsCursors`, `yjsPositions`, `yjsUndo`, `loroCursors`, `automergeCursors`, `setCollaborators`, `collaboratorsOf` | `yjsSync.cursors`, `yjsSync.positions`, `yjsSync.undo`, `loroSync.cursors`, `automergeSync.cursors`, `collaborationCursors.set`, `collaborationCursors.collaboratorsOf` | R15. The sync plugin no longer changes a transaction inside its own `apply`. |
| markdown | `markdownCopy()` and `markdownPaste()` only | also `markdown(options)`, their union | What the docs promised. |
| table-of-contents | `@editor-components/toc`, its `Heading`; the layer `editor-components.toc` | `@editor-components/table-of-contents`, `HeadingEntry`; `editor-components.table-of-contents` | A package is named for its feature, which is `tableOfContents`. |
| extensions | `/toggle-list`, `/toggle-heading`, each re-exporting `isFolded`, `toggleFold`, `toggleFoldAt`; `ToggleListOptions` | `/collapsible-list`, `/collapsible-heading`, `CollapsibleListOptions`; `/folding`: `folding()`, `folding.isFolded`, `folding.toggle`, `folding.toggleAt` | Entries named for what the feature is; one entry for folding. Stored node names (`toggleList`, `toggleHeading`) and block-type ids stay. |
| react | `defaultAction`, `SetRef`, `shallowEqual`, `useIsomorphicLayoutEffect`, `useLatest`, `useMergedRef` in the root | `@editor-components/react/utils` | Generic React helpers aren't editor API. |
| mentions | `dateMentions.label`, `.dayAndTime`, `.formatRange`, `.formatLong`, `.fromISO`, `.toISO`, `.firstDayOfWeek`, `.suggestions` | `dateLabel`, `dayAndTime`, `formatDateRange`, `formatLongDate`, `fromISODate`, `toISODate`, `firstDayOfWeek`, `dateSuggestions` from `/dates/format` | Formatting helpers the registry needs, apart from the feature. |
| code-block, extensions, table, block-actions, find, review | `codeBlock.delete`, `.deleteAt`, `.leave*`; `list.splitItem`; `blockquote.leave`; table creators with the position last, `deleteLine`; `insertBlockAt`; `find.prev`; `review.goTo(±1)` | `codeBlock.remove`, `.removeAt`, `.exit*`, `.targetOf`; `list.continueItem`, `.continueOrExit`; `blockquote.exit`; `table.*At(pos, …)`, `table.removeLineAt`; `blockActions.insertAt`; `find.previous`; `review.next`, `review.previous` | R22 and R23: `remove` and `exit`, a required position first with `…At`. |
| autocomplete | `autocompletion.keys.{start, pick, …}` | `autocompletion.open`, `.accept`, `.close`, `.next`, `.previous`, `.nextPage`, `.previousPage`, `.left`, `.right`, `.keepCaret` | Commands are members (R4), named as CodeMirror's `startCompletion` and `acceptCompletion` are. |
| composer, link-popover, media, embed, find, emoji | `canSend`, `isEmpty`, `isPending`…, `addFiles`, `composerConfig`, `trayFocusRequested`, `data-pending`; `mode === "edit"`; `width`, `setWidth`, `hasCaption`; `canConvert`; `canReplace`, `regex`; `EmojiMenuAnchor`, `UseEmojiMenu` | `composer.isSendable`, `UseComposer.sendable`, `empty`, `sending`…, `addAttachments`, `composer.settings`, `attachmentsFocusRequested`, `data-sending`; `editing`, `data-editing`; `blockWidth`, `setBlockWidth`, `captioned`; `convertible`; `replaceable`, `regexp`; `VirtualAnchor` (from react, `contextElement` required), `EmojiSuggestionsValue` | R24 and R26: an answer is a bare adjective. |
| extensions, placeholder, toolbar, code-highlights, message | `clickBelow({ node })`, `color({ blocks })`, `blockquote({ enter: "leave" })`, `BlockType.keys`; `placeholder({ strategy })`, `placeholderDecoration`; `Toolbar.Button enabled`; `useBubbleMenu({ shouldShow })`; `codeHighlights({ highlights })`; `Message.Root markdown` | `{ type }`, `{ types }`, `"exit"`, `BlockType.shortcut`; `{ show, markEmptyBlock }`; `disabled` (a boolean or a predicate); `{ show }`; `{ highlighter }`; `markdownSource` | Options named for what they hold. |
| extensions (text-align, hard-break) | ⌘⇧L/E/R/J and Shift-Enter, ⌘Enter in plain keymaps | `textAlign.set(align)`, one named command per alignment; `hardBreak.insert` | Every key a feature binds is a named command (audit rubric 6). |
| core, media, find | `changedNodes`, `formatFileSize`, `scrollerOf` public | `@internal` | Helpers of our own parts. |

### Audit rubric 7: contracts in public types, entries as features, inputs computed one way

| Package | Before | After | Reason |
|---|---|---|---|
| core | `Facet.Filled<T>` | removed | A type-level tool for writing a facet's `combine`; a signature that named it said how it was built. `check-api` now fails on any of core's facet-writing tools in another package's API. |
| composer | `composer.settings` combined as `Facet.Filled<ComposerSettings>` | `ResolvedComposerSettings` | The type names what a reader gets. |
| mentions | `mentionAttrsOf(node): Facet.Filled<MentionAttrs>` | `ResolvedMentionAttrs` | Same. |
| mentions/dates | `normalizeDate(value): Facet.Filled<…>` | `ResolvedDateValue` | Same. |
| autocomplete | resolved options typed with `Facet.Filled` | `ResolvedAutocompletionOptions` | Same. |
| extensions | `./changes` (`changedNodes`) | core `@internal` | A helper of the packages' own parts, not a feature. `check-entries` fails on an entry that isn't one. |
| extensions | `./files` (`filePasteHandler`, `fileDropHandler`, their contexts) | `@editor-components/core` | Built-in facets, beside `plugin` and `keymap`; every file feature (media, composer) reads them. |
| extensions | `./scroller` (`scrollerOf`, `ScrollerOptions`) | core `@internal` | A DOM helper of the packages' own parts. |
| core | `plugin.of((ctx) => …)`, `keymap.of((ctx) => …)`, `inputRule.of((ctx) => …)`; `PluginSource` | `plugin.compute(deps, (ctx) => …)` and the same for keymaps and input rules; `PluginSource` removed | One way to derive an input from the schema or other facets, as every other facet's; `of` takes a value. A computed input may read a `from` facet. |
| core | `dispatchFilter` used to add announcements | `announcement.of((before, after) => text)` | What a screen reader hears of a state is derived from the state, said once it rests; no transaction is changed to carry it. `announce` stays for what an edit did. |
| core/binding | (none) | `ownUndoEvent`, `isOwnUndoEvent` | Edits that are an undo event of their own: a picked completion, `history.isolate`. |
| extensions/history | `history.isolate` started an event | ends one too | An isolated edit joins neither the edit before it nor the one after. |
| math, review | `mathEditMode`, `suggestionId` kept the first input silently | `Facet.combineConfig` | Two different values conflict, and throw. |
| collaboration | the binding filter marked transactions (`skipHistory`, an effect) | judges them and leaves them as they are | `history` maps its events over another peer's change and another history's undo without recording them. |
| react | `useEditorView()` threw outside an editor | null outside an editor | A part that may sit outside one (a menu in a sidebar) reads it without a `try`. |
| react (tokens) | (none) | `--editor-bullet-1`…`-3`, `--editor-number-1`…`-3`, `--editor-list-marker-width`; `--editor-menu-item-padding`, `--editor-menu-item-gap`, `--editor-menu-item-font-size`, `--editor-menu-padding` | A look sets each level's marker and a menu row's measures as tokens, not by restating the rules. |

#### Not applied

- **`composer.send` as the "can send?" dry run** (naming C): the send command claims Enter even with
  nothing to send, so its dry run answers "is Enter mine?", not "can I send?". `composer.isSendable`
  is the reader.
- **`BlockType.shortcutLabel`**: the value is a key name (`Mod-Alt-1`), not a label; `shortcut`.
- **`Facet.Dependency` `@internal`**: `compute(deps)` takes it, so it is in the namespace instead.
- **`codeBlock.targetOf` `@internal`**: mermaid reads it.
- **Emoji-components' field names** under `EmojiSuggestionsValue`: the shape is theirs.
- **`effectListener`, `useEffectListener`**: hear effects, not React effects; kept beside `StateEffect`.

### Audit rubric 8: nothing view-only, shapes named, the drop decided once

Every judgement and rewrite of a transaction runs in `state.apply`, so a bare `EditorState` ends where
a view does; `test/state-apply.test.ts` holds the two to one document in the suggest mode and through
the Automerge binding. The code lints read the syntax tree, and `test/checks.test.ts` holds each to
audit 8's violations.

| Package | Before | After | Reason |
|---|---|---|---|
| core | `dispatchFilter`, a facet of filters that replace or drop a dispatched transaction, run only by a view's dispatch | removed; core's own `rewrite` (`@internal`), run in `state.apply` | A public path where a view and `state.apply` disagree. A transaction is refused by a plugin's `filterTransaction`, changed by a `correction`, and recorded otherwise (the suggest mode) by a rewrite that the mode's guard judges it by and `state.apply` appends, as CodeMirror's `transactionFilter` runs in `state.update`. |
| core (`/binding`) | `filterDispatch(state, tr): Transaction \| null` | `correctTransaction(state, tr): Transaction` | Nothing drops a transaction at dispatch any more. A view applies its result in place of `tr`; applying `tr` as it is ends in the same state. |
| core | `Facet.combineConfig<Options, Defaults>(…): Facet.CombinedConfig<Options, Defaults>`; `Facet.CombinedConfig` | `Facet.combineConfig<Config>(inputs, defaults, combine?): Config`, `Config` from the facet's output type; `Facet.CombinedConfig` removed | CodeMirror's signature: the caller names the type it gives, and core exports no mapped type for it. |
| review | the suggest mode's record a dispatch filter; a composition recorded by a transaction its plugin's view built | `rewrite.of`; the composition recorded in the transaction that ends it, in `state.apply` as in a view | A bare state records a suggestion as a view does. |
| collaboration | Automerge's peer change marked, and fixed to what the replica holds, in a dispatch filter | a filter that notes it and an appended transaction of the peer's | The same in `state.apply`. |
| extensions/drop-indicator | `dropsAt(doc, pos, slice): boolean`, for the line alone | `blockDrop(doc, pos, slice): Slice \| null`, read by the line and by the drop | What the line shows is what lands: a numbered item dropped above bullets stays its own list. |
| autocomplete | `autocompletion.optionId(id, list: Pick<CompletionState, "path">, index)` | `autocompletion.optionId(id, path, index)` | A signature names its shapes; `check-api` fails on `Pick`, `Omit`, `Partial` and `Required` outside component props and single-type patches. |
| embed | `BookmarkMetadata = Partial<Pick<BookmarkAttrs, …>>`; `embed.setAttrs(attrs: Partial<EmbedAttrs> \| Partial<BookmarkAttrs>)` | `interface BookmarkMetadata`; `embed.setAttrs(attrs: Partial<EmbedBlockAttrs>)`, `EmbedBlockAttrs` (new) | Same. |
| extensions | `CalloutOptions = Partial<CalloutAttrs>`; `color.markdown(Pick<ColorOptions, "highlight">)` | `interface CalloutOptions`; `color.markdown(ColorOptions)` | Same; a feature's Markdown member takes the feature's options. |
| code-block, mentions | `codeBlock.markdown(Pick<CodeBlockOptions, "captions">)`, `mentions.markdown(Pick<MentionsOptions, "kinds">)`, `formatLongDate(iso, Pick<DateFormatOptions, "locale">)` | take `CodeBlockOptions`, `MentionsOptions`, `DateFormatOptions` | Same. |
| mentions | `PageResolver` returns `Omit<MentionAttrs, "kind">` | returns `MentionAttrs` (its `kind` is `"page"`) | Same. |
| media | `MediaFileOptions = Pick<MediaBlockSpec, …>`; `parseFigure`/`figureAttrs` on `Pick<MediaAttrs, "align" \| "aspectRatio">`; `setAttrs(Partial<MediaBlockAttrsOf<N> & MediaAttrs>)` | `interface MediaFileOptions` (`MediaBlockSpec` extends it); `MediaFigureAttrs` (`MediaAttrs` extends it); `setAttrs(Partial<SetMediaAttrs<N>>)` | Same. |
| toolbar/react | `useBubblePlacement(Pick<UseBubbleMenu, "open" \| "anchor" \| "endAnchor">, …)` | `useBubblePlacement(BubbleAnchors, …)`; `UseBubbleMenu` extends `BubbleAnchors` | Same. |

### Looks as tokens: a look sets values, never restates the base

Each look restated base CSS wherever a part read a fixed Tailwind class or a fixed value, so 2,126
of its rules were overrides. The parts and the base now read tokens, each defaulting to the shadcn
variable or the value it replaced, so an unstyled editor draws as before and a look sets a value.

| Package | Before | After | Reason |
|---|---|---|---|
| react (`/tokens`) | `TokenSpec`: `name`, `value`, `fallback`, `doc`; 74 tokens | `TokenSpec.reads` (new): what a part reads in a token's place while it is unset, when that is a shadcn/ui variable or a value rather than a token; 273 tokens, none removed. A radius reads `--radius` where the part sits (`calc(var(--radius) - 2px)`), not `--radius-md`, which resolves on the root | `check-css` holds every read of an unset token to its declared `reads`, so a look's value and the default can't drift apart. |
| react (tokens) | (none) | Parts' surfaces: `--editor-popup-*`, `--editor-toolbar-*`, `--editor-tooltip-*`, `--editor-menu-*` (row, label, separator, icon, shortcut, padding by axis, and how a menu fades in: duration, typed duration, easing, scale, origin), `--editor-button-hover`, `-radius`, `--editor-switch-track`, `-checked`, `--editor-outline-line`, `-active`, `--editor-composer-*` (`-send-radius` among them), `--editor-media-*`, `--editor-bookmark-border`, `-radius`, `--editor-progress-track` | The registry's parts take their sizes, corners and colors from these, the shadcn way, instead of fixed classes a look had to beat. |
| react (tokens) | (none) | Text: `--editor-link-color`, `-weight`, `-opacity`, `-decoration`, `-hover-decoration`; `--editor-code-border`, `-shadow`; `--editor-code-block-padding-block`, `-padding-inline`, `-color`, `--editor-code-header-space`; `--editor-mention-margin`; `--editor-query-*` (the `/`, `@` or `:` chip); `--editor-divider-color`; headings, block room, callouts, tables and to-dos | Measured values every look set by restating a rule. Toggle headings read `--editor-h1-space`…`--editor-h6-space`. |
| react (tokens) | `--editor-bullet-1`…`-3`, `--editor-number-1`…`-3` | adds `--editor-bullet-font`, `--editor-number-font`, `--editor-number-numerals` (tabular), `--editor-list-marker-inset`, `--editor-bullet-shift`, `--editor-bullet-deep`, `--editor-number-deep`, the box layouts and the checkbox tokens | The three markers repeat at any depth, and a look that holds one past the third sets the deep token, so the depth-9 marker test passes in every look. |
| message | inline code restyled inside a message (`0.85em`, its own padding and fill) | the page's inline code tokens; a box keeps `--editor-box-space` past the gap | A message's text is the page's text; a look sets it once. |

### Audit rubric 9: one transaction path, checks that run what they plan

A view and `state.apply` now take one path: `correctTransaction` rewrites a transaction before it
applies, a view dispatches its result, and the mode's guard refuses what it would have rewritten when
it reaches `state.apply` as typed. `test/state-apply.test.ts` undoes and redoes after every step in
every mode, a bare state against a view. The transaction and combine lints read the type checker
(`scripts/checked-rules.ts`), and every check that plans units of work fails when fewer ran
(`scripts/plan.ts`).

| Package | Before | After | Reason |
|---|---|---|---|
| core | `Facet.combineConfig` dropped an option with no default and took the first input's value on a conflict | keeps every option of every input; two inputs setting one differently with no merge throw a `RangeError` (`core/config-conflict`) naming it; defaults fill only what's missing | CodeMirror's `combineConfig`. An option silently lost or silently won is a configuration bug found late. |
| core (`/binding`) | `correctTransaction` swapped in the suggest mode's record in a view, while `state.apply` applied the edit, then appended its inverse and the record | the rewrite runs only in `correctTransaction`; `state.apply` refuses (the guard) a suggest-mode edit given as typed; `rewrite.ts` is folded into `correct.ts` | ProseMirror's `state.apply` can't replace a transaction, and appending the inverse carried plugin positions through the edit, so a comment on struck text lost its range and undo differed from a view's. |
| core | a correction ran in a view's dispatch and again in `state.apply` | appended in `state.apply` alone; a listener hears the edit, then its correction | One place that adds a correction's steps, in a view as in a bare state. |
| review, react | the suggest mode's composition record and `useDeferredContent` built an `EditorState` of their own | derived from the real state (`state.apply`, `setContent`) | A state built aside misses the editor's plugins. |
| extensions | `activeBlockTypeOf` read a paragraph as plain by the document's first default, a page's title | by its place's default (`contentMatchAt`) | Turn into from the grip ticked Text on a one-paragraph quote or callout under a title. |
| code-block | `code-block.ts`, 898 lines | `node.ts`, `commands.ts`, `view.ts`, `markdown.ts`, and `code-block.ts` assembling them | One module per concept, as CodeMirror's are. The API is the same; its snapshot changes only in how the declaration file qualifies prosemirror-model's types. |
| extensions, composer, table, collaboration | `inactiveSelection` and a composer's `autoFocus` dispatched inside React's commit; a table cell's `colspan` warned under react-prosemirror; `yjsSync` drew the whole document again whenever the plugins changed | dispatched after the event or commit; `colSpan`, `rowSpan`; the drawing kept (`docs/upstream/y-prosemirror-rerender.md`) | The end-to-end tests now fail on a console warning they don't expect (`apps/demo/e2e/test.ts`). |

### Tokens as shadcn's, looks as registry styles

The editor's tokens are shadcn/ui's variables and a few of its own. A part's look is its Tailwind
classes, which read those variables, so a look is a registry style: its own copy of the components
it changes, as shadcn's New York is, not a sheet of overrides. The packages ship only what the
editor needs to work; how the text looks is the registry's `editor.css`, which the user owns.

| Package | Before | After | Reason |
|---|---|---|---|
| react (tokens) | 273 tokens: `--editor-font`, `--editor-font-mono`, the menus', toolbars', popups', composer's, tooltip's, list markers', media's, links' and code's (`--editor-menu-item-height`, `--editor-popup-shadow`, `--editor-composer-send-radius`, `--editor-bullet-layout`, …) | 39: `--editor-font-size`, `--editor-line-height`, `--editor-block-gap`, `--editor-page-content-width`, `--editor-page-wide-width`, `--editor-page-gutter`, `--editor-selected`, the syntax colors (`--editor-code-*`) and what the parts set as they run (`--editor-media-width`, `--editor-page-inset`, …) | A part's size, fill and shadow is a class the user edits in the installed file; shadcn's `--font-sans` and `--font-mono` name the typefaces. |
| react | `theme.css`'s `@theme` utilities for the tokens (`rounded-editor-popup`, `shadow-editor-popup`, `font-editor`, …) | `@theme inline` for the editor's own: `bg-editor-selection`, `text-editor`, `leading-editor`, `gap-editor-block`, `max-w-editor-page`, `px-editor-gutter`, `text-editor-code-*` | The utilities shadcn's theme gives, for the variables that remain. |
| react | `editor-menu-scroll-fade`, set by `--editor-menu-scroll-fade`, `-mode`, `-curve` | `editor-menu-scroll-fade` (1rem), `editor-menu-scroll-fade-<n>`, `-progress`, `-ease` | A utility's length and modifiers, as Tailwind's own take them. |
| react, extensions, code-block, media, embed, math, mentions, columns, table-of-contents, mermaid, autocomplete, collaboration | `styles.css`: what each draws, and how it looks | `styles.css`: what it needs to work (white-space, the selection, what a fold hides, positioning) | How it looks is `components/editor.css`, installed by `@editor/init`; `content.css` is 14 KB as written, about 1.3 KB minified and compressed. |
| block-selection, comments, message, page, review, table | `./styles.css` | removed | Each drew only how it looks, now in `components/editor.css`; each package is `sideEffects: false`. |
| registry | a look's `<look>.css`: variables and overrides | `<look>.css`, its variables only; `registry/styles/<look>.ts`, the classes it gives each part by its `data-slot` or `cn-*` hook; its copies of the parts (`npm run build:styles`); `<look>-editor.css`, the text at its sizes | A look is a style: components with other classes. `check-css` holds each file to its role. |
| registry | `autocomplete-menu`'s `sideOffset`, `alignOffset` set `--editor-menu-trigger-gap`, `--editor-menu-trigger-shift` | the Positioner's offsets, in place of the style's margins | No token to carry them. |
| react, extensions, code-block, media, embed, math, mentions, columns, table-of-contents, mermaid, autocomplete, collaboration | `styles.css`; react's `base.css` and `content.css` | removed; what editing needs is set on the elements: `Editor.Content`'s inline `white-space`, `overflow-wrap` and ligatures, `hidden` on a folded toggle's body, the gap cursor drawn as a decoration, inline `user-select` and `pointer-events` on widgets and node views' chrome | The packages ship no CSS but the optional tokens, so an editor with no stylesheet works and any tool styles it. |
| react | `Editor.Content`'s `unstyled` (`data-unstyled`) | removed | Nothing of the packages' styles the text, so there is nothing to opt out of. |
| core | (none) | `nodeAttributes`, `markAttributes` (static facets, by node or mark name, fixed or a function of the node), `attributesOf`, `resolveAttributes`, `AttributesFor`, `ViewAttributes` | Classes on the text, as `nodeSpecs` keys a node's spec: one facet keyed by name, the view's only, so `DOMSerializer.fromSchema` (HTML export, the clipboard) leaves them out. |
| react | parts drew through Base UI's `useRender`, prop types `useRender.ComponentProps<T>` | `usePart` (in `/utils`), `PartProps<T, State>` with `className` and `style` as values or functions of the state, `render`, and the state as `data-*` attributes; `useNodeAttributes`, `useNodeParts`, `joinProps`, `withStyle`; `mergePartProps`, `mergeRefs`, `stateAttributes` | One part shape, Base UI's, without a Base UI dependency in each package; a node view's parts take their `nodeAttributes` by `data-slot`. |
| react | `defaultAction` skipped the part's action on `preventDefault()` | the part's handler is skipped when the app's calls `event.preventEditorHandler()` (or `preventEditorHandler(event)`), or prevents the default | A way to skip the part's own handler that doesn't also cancel the browser's. |
| toolbar | `Toolbar.Button` wrote `data-active`, `data-disabled` | its state `{ active, disabled }` (`ButtonState`), written as `data-*` and given to `className`, `style` and `render` | A state-function class, as every part takes. |
| mermaid | `pre:has(> [data-slot=code-preview] > [data-mode=preview]) > code { display: none }` in `styles.css` | `nodeAttributes` for `code-text`: `hidden` while the block shows only its diagram | The package's own state, set by the package. |

### Separation round: react-prosemirror's state, change details, parts that select

React is glue over react-prosemirror (4.0.2): its contexts, state store and hooks are the ones the
parts read, and a feature's state, with why it changed, is its plugin's.

| Package | Before | After | Reason |
|---|---|---|---|
| react | `EditorStore`, `createEditorStore`, the store and `drawnOnly` in `EditorContext` | removed; `useEditorState(select, equal)` is react-prosemirror's `useEditorStateSelector` with equality kept, `useMode` and `useEditable` read `useIsEditorStatic()` | react-prosemirror keeps the state for the render it is in and throws away a torn render; a second store kept the committed one beside it. `EditorContext` keeps only what react-prosemirror has no word for: `addExtension` and `reconfigure` (now `swaps`), for `Editor.Root`. |
| react | `Editor.Provider`, `ProviderProps` | removed | The parts work in any react-prosemirror `<ProseMirror>`, the app's own controlled one included: its state has `ownedView()`, its views are `viewComponentsOf(state)`, and its dispatch is `useEditorDispatch(setState)`. A view the app made without react-prosemirror was Provider's only other use, and no example needed it. |
| react | `useEditorState()` outside an editor returned the selector of nothing | throws `react/outside-editor` | There is no state to read outside a `<ProseMirror>`. `useEditorView()` is still null there, for a menu that also serves fields of its own, and `usePhrase` still says English. |
| react | `useExtension` under an app's own view threw `react/extension-under-provider` | `react/extension-outside-root`, and nothing under a drawn-only view | The code names where it is called, not a removed part. A compartment (`useCompartment`) still swaps under the app's own view, by `compartment.reconfigure` effects. |
| react | `useCommandEffect` ran its command in a microtask after mount; `useFocusChange`, `useEffectListener` kept a view and listeners of their own | they run in react-prosemirror's `useEditorEffect`, `useEditorEventCallback` and `useEditorEventListener` | Its effects run once the view has the state the render drew, and its callbacks read the view as it is. |
| react | `mergeRefs` | removed; `useMergedRef(own, passed)` wraps react-prosemirror's `useMergedDOMRefs` | One merge, react-prosemirror's; the wrapper takes the unset refs its types refuse. |
| react | `onStateChange(state, transactions)`, `onDocChange(doc)` | `onStateChange(state, details)`, `onDocChange(doc, details)`; `details` is an `EditorChangeDetails` (`reason`, `event`, `transactions`, `state`, `cancel()`) | Every change callback is `onXChange(value, details)`; canceling keeps the state as it was. |
| react/utils | (none) | `useValueStore`, `useStoreSlice`, `ValueStore` | A Root's value as a store, for each part to select its slice: a part whose slice is equal doesn't draw again. |
| core | (none) | `ChangeDetails`, `ChangeReason`, `ChangeSource`, `ChangeListener`, `changeDetails`, `markSource`, `reasonOf`, `sourceOf`, `tellChange`; the keymaps mark what their commands dispatch with the key (`"editorSource"`, a kept meta) | Why a change happened, read from the transaction: the key, the pointer, a paste, a drop, a cut, typing, another peer, or code. |
| autocomplete | `highlight(index)`, `acceptAt(index)`; the hook's `close()` | each takes a `source`; `autocompletion({ onOpenChange, onQueryChange, onHighlightChange })`, `useAutocomplete(listeners)`, `autocompletion.listener`, `autocompletion.queryOf`; a list's `highlightReason` and `moved` | The query, its highlight and why it moved are the plugin's; a listener's `cancel()` puts the list back, or closes it for the word where typing changed it. `useCompletionPreview` reads `moved` from the plugin. |
| find | `find()`, `find.openWith(query)`; `useFind()` | `find({ onOpenChange, onQueryChange })`, `find.listener`; `find.openWith(query, source)`; `useFind(listeners)`, its `setQuery` and `close` a `source` | The same shape as autocomplete's. |
| comments | `comments.setActive(id)` | `comments.setActive(id, source)`; `comments({ onActiveChange })` | A click in commented text says `"pointer"`; cancel keeps the comment that was active. |
| code-block/react | `onPick(language)`, after the change | `onPick(language, details)`, before it; `pick(language, source)` | A listener can refuse a pick. |
| block-handle/react, media/react | `setMenuOpen(open)`, `setPickerOpen(open)` | each takes a `source`, a menu's `onOpenChange` details | The transaction says why the menu opened. |
| media/react | `Placeholder`'s `onClick` and `onMouseDown` replaced the app's | the app's run first, and `preventEditorHandler()` skips the part's | Every part's handler order. |
| emoji/react | the prop getters merged with Base UI's `mergeProps`, the getter's handler running whatever the app's did | `mergePartProps` | The same order. |
| autocomplete, block-handle, code-block, composer, emoji, link-popover, math, media, message, page, table | `@base-ui/react` as an optional peer | removed | None of them imports it. |
| core | (none) | `MenuItem`, `MenuItemState`, `MenuItemOptions`, `menuItemState`, `menuItemKeys`, `markItem`, `blockTypeItem`, `wrapItem`, `commandItem` | What a toolbar or a menu offers, as data, in prosemirror-menu's words: `run`, `select` (offered), `enable` (applies; by default `run`'s dry run), `active` (on). It draws nothing; the app draws it. |
| extensions | (none) | `bold.item`, `italic.item`, `underline.item`, `strike.item`, `code.item`; `blockItemsOf(state)`, `blockItemOf(type)` | Each feature's items, made once: a toolbar's block buttons read the same `blockTypesOf` list as the `/` menu and "Turn into". |
| toolbar | `BubbleMenuState` was `{ dismissed }`; focus and the pointer were `useBubbleMenu`'s React state | `{ dismissed, focused, pressed, source }`, `bubbleMenuShows(state, { show, toolbarFocused })`, `textSelected`, `bubbleMenu.open` | Whether the toolbar over the selection shows, and why it last changed, is editor state, read the same in any framework. The hook keeps only focus in the toolbar, which the editor can't see. |
| toolbar/react | (none) | `useCommandState(item \| command, options)`, `useMenuItems(items)`, `useToolbar({ orientation, loop })`; `CommandState`, `CommandButtonProps`, `MenuItemWithState`, `ToolbarOrientation`, `UseToolbar`, `UseToolbarOptions`; `useBubbleMenu()`'s `reason` | A toolbar of your own from hooks and plain buttons: each button selects its own item's state and re-renders only when it flips; `useToolbar` moves focus as prosemirror-menu's `keyboardMoveFocus` does, with Home, End and right-to-left. |
| toolbar/react | `Toolbar.Root`, `.Group`, `.Button`, `.Separator` were Base UI's `Toolbar` parts; `RootProps`, `GroupProps`, `SeparatorProps` its props | parts over `useToolbar` and `useCommandState`, with `orientation` on `Root` and `Separator` and `data-orientation`; `@base-ui/react` is no longer a peer | One set of keys and one button, the hooks', for the parts and for a toolbar of your own. Every item stays in the Tab order, and Tab leaves by an end item, as React Aria's toolbar does. |
| core/binding | (none) | `readDOMSelection(view)` | Read the browser's selection into the state before dispatching from the end of a gesture: react-prosemirror draws the state's selection on every transaction, and one dispatched before ProseMirror reads a tap's or a read-only double-click's selection draws the old one back. The bubble menu's release reads it. |

### Audit rubric 10: decided before applied, the view's attributes, one binding

A change a listener refuses is never applied, so nothing undoes it; view attributes are the view's,
never the schema's; and every binding applies a dispatch with one function.

| Package | Before | After | Reason |
|---|---|---|---|
| core | `tellChange(listeners, value, source)`, `changeDetails(source)` public, `reasonOf(tr, state)` | `changeListener(key, select, listener, { source })`, `isChangeCanceled(tr, key)`; `changeDetails` `@internal`; `reasonOf` removed, `sourceOf(tr, state).reason` | A feature declares what it listens to, and the dispatch asks every listener against the proposed state before applying it. `cancel()` refuses the transaction, or keeps its edit and leaves only that feature's change out. The plugin views that dispatched to undo a canceled change are gone, and a lint (`updateDispatches`) fails that shape. |
| core | `ChangeReason` read after the fact; typing was `"imperative"` | the bindings tag each transaction made during a DOM event (keys, input and composition, paste, cut, drop, pointer); `"imperative"` only when none is in flight | The reason is known where the change starts. The reasons stay one flat union rather than CodeMirror's dotted `userEvent` names with prefix matching: eight reasons, compared with `===`, and a feature's own (`"focus-out"`) through `markSource`. |
| core/binding | (none) | `applyDispatch(state, tr, { view, onChange })`, `AppliedDispatch`, `ApplyDispatchOptions`, `componentsOf`, `hasMarkComponents` | Corrections, filters, change listeners and settling are one function, which core's `dispatchTransaction`, `Editor.Root` and `useEditorDispatch` all call. |
| core/binding | `readDOMSelection(view)`, `readMutations(view, mutations)` | `@internal`, in one module of prosemirror-view reaches (`view-internals.ts`); the selection read is `flushDOM(view)`, a `forceFlush` | They wrap prosemirror-view's private `domObserver`, whose version a test pins; a lint fails any public export from that module. |
| core | `nodeAttributes`, `markAttributes` static, drawn by patching the schema's `toDOM` (`withViewAttributes`) | non-static facets drawn as node decorations by one plugin that maps through edits and redraws only what changed; marks by mark views, or a framework's components; `nodeContext()`, `markAttributesOf(state, mark)` | A given or derived schema draws them too, `htmlOf` and the clipboard never carry them, and a compartment swaps a look while the editor runs. `nodeContext()` writes where each block sits (`data-in`, `data-depth`, `data-first`, `data-last`, `data-after`). |
| core | `setBlockType(type)` on a node that isn't a textblock threw from prosemirror-commands | answers false | A menu asks every item whether it applies; `menuItemState` names an item whose command throws (`core/menu-item-threw`). |
| react | (none) | `useEditorDispatch(setState)`, `ownedView()`, `viewComponentsOf(state)`, `ViewComponents` | A `<ProseMirror>` of the app's own applies each transaction as `Editor.Root` does, in every mode, and draws the same node and mark components. react-prosemirror's mark view constructors draw nothing (`docs/upstream/react-prosemirror-mark-view-constructor.md`), so its marks are components. |
| react | `EditorContext`'s `reconfigure` | `swaps`, one path for every compartment swap | `useCompartment` and `useExtension` batch their swaps into one transaction, under `Editor.Root` and under the app's own view. |
| autocomplete | `autocompletion.listener`, a facet | `autocompletion.listener(listeners)`, an extension of change listeners | Listeners are change listeners, asked before the change applies. |
| find | `find.listener`, a facet; `useFind().setOption(option, on)` | `find.listener(listeners)`; `setOption(option, on, source)` | The same; a toggle says it was pressed. |
| find/react | `Find.Toggle` was Base UI's `Toggle` | a part through `usePart`, with `aria-pressed`, `data-pressed`, `ToggleState` | Every find part draws the same way and takes `render`. |
| composer | a failed `onSend` was silent | `onSendError(error, message)`; without it, a development warning (`composer/send-failed`) | The host says why the message came back. |
| toolbar | `useBubbleMenu` threw without `bubbleMenu()` (`toolbar/missing-extension`) | adds `bubbleMenu()` under `Editor.Root`, closed until the editor has it; `bubbleMenu()` is one extension | A selection toolbar is one component, with no gate around it. |
| react | 21 cascade layers, one per package | `tokens`, `base`, `styles`, `state` | The packages ship no CSS; the registry's rules for each package are in `base`, in source order. |
| toolbar | Escape put the toolbar away only where another extension's Escape (a block selection) took the selection off text | `bubbleMenu.closeOnEscape`, Escape bound at the lowest precedence by `bubbleMenu()` | Putting the toolbar away is the toolbar's own behaviour, in every editor. |
| toolbar/react | `useToolbar` took every key and focus that React bubbled to it, a portaled menu's too; Tab from a floating toolbar was the browser's | `useToolbar` answers only to its own items; `useBubbleMenu`'s popup sends Tab to the page's next stop after the editor (or back to the text), and Shift+Tab to the text | A menu a toolbar button opens walks by its own keys, and Tab never leaves focus on the page. |
| core | a key on a node view's button ran the editor's keymap (Enter split the block and cancelled the press) | a key whose target is a control in the text (focusable and not editable) is the control's | One rule for every node view's control, rather than a `stopEvent` on each. |

### Round a11: marks drawn one way, dark by `.dark`

| Package | Before | After | Reason |
|---|---|---|---|
| core/binding | (none) | `attributedMarkSpec(mark, inline, list)` | What a mark given `markAttributes` is drawn as, for the view's own mark views and a framework's components alike. |
| react | (none) | `--editor-comment`, `--editor-inserted` | A comment's highlight and a suggestion's inserted text, which shadcn has no variable for; deleted text reads `--destructive`. 41 tokens. |
| react | `tokens.css` defaults in `light-dark()`, which follows `color-scheme` | light on `:where(:root)`, dark under `:where(.dark)`; `TokenSpec.dark` | The defaults switch with shadcn/ui's `.dark` class alone. |
| react | `tokens.stylex` left out every token with no default | every token; one with no default is `initial`, which leaves it unset | A StyleX style can read and set every token. StyleX has no class condition, so its dark defaults stay `light-dark()`. |
| extensions/color | `color.paletteCSS` wrote `light-dark()` | the light values on `selector`, the dark ones under `.dark` on it or above it | As shadcn/ui themes dark. |
| react | `Editor.Static` drew marks with the extension's `markComponents` alone, so `Message.Root` and every read-only document lost `markAttributes` | `Editor.Static`, `Editor.Root` and an owned view all draw with `viewComponentsOf(state)` | One path from a look to a mark's element, whichever `<ProseMirror>` draws it. |

### Round a12: read-only text keeps its caret, a sent message its document

| Package | Before | After | Reason |
|---|---|---|---|
| core | `"comment"` and `"view"` made the view `editable: false` (`contenteditable="false"`, `tabindex="0"`): no caret, and prosemirror-view runs no key binding in an uneditable view, so Shift+arrows selected nothing and Alt+F10 never reached the toolbar | the view stays editable in every mode, as CodeMirror's does with `readOnly`; the mode's guard refuses the edits, `beforeinput` is refused before the browser types, and the text has `aria-readonly`, `inputmode="none"` and `spellcheck="false"` | A comment-only reader selects and comments from the keyboard, as in Google Docs. |
| core | a key binding whose edit the mode refused still took its key | a binding whose transactions the mode refuses doesn't apply (`composingKeymap`), so the key goes on to the next binding and the browser | Every binding that leaves the document alone runs in every mode; none marks itself. Tab in a list moves focus on in a read-only text. |
| all | features read `view.editable` for whether the person may edit | `mode.isEditable(view.state)`; `check-helpers` refuses `view.editable` | The mode says it, once; a view is editable in every mode. |
| block-handle | `blockHandle.openMenu` opened in every mode | applies only where the mode can edit | The menu's actions edit blocks. |
| block-handle | the handle followed a mouse alone; a tap showed none, so a phone had no way to the block's menu | a tap shows the tapped block's handle | Move, duplicate and delete on touch, through the same handle and menu. |
| block-selection | a click beside the text ran the `handleClick` props with a press on the page around the editor, whose target is outside the document (math resolved `posAtDOM` to -1 and threw) | only for a press on the editor's own element; the page around it puts the cursor in the nearest block | ProseMirror never gives a click handler a target outside the document, and neither does a feature. |
| embed | a frame drawn without its document (saved HTML, a server, hydrating) kept every allowance, so Safari logged `allow-presentation` | those frames get only the allowances every browser knows | One function makes every frame's sandbox, from what its browser knows. |
| composer | `SentMessage.text` beside `doc` | `doc` alone; `composer.messageText(doc)` | A host that kept the text dropped the message's marks, code and mentions. Keeping the document, which `Message.Root`'s `content` takes, is now the only way to keep the message. |
| core | `nodeContext()` wrote node names as the schema has them (`data-in="list_item bullet_list"`), which Tailwind can't write in a variant (`_` is a space), so styles matched by a prefix | kebab-case: `data-in="list-item bullet-list"`, `data-after="checklist-item"` | A variant names a node whole: `data-[after=checklist-item]`. |
| core | — | `decorationAttributes` and `decorationAttributesOf(state, name, own)`: classes for what plugins draw, by the name each plugin gives it (`comment`, `inactive-selection`, `block-selected`, `placeholder`, `toc-target`, `autocomplete-query`, `column-drop`, `collaborator-selection`, `collaborator-caret`, `collaborator-label`) | A look styled those through one root class of descendant selectors (about 4,500 characters); each now takes its own classes, and the root about 1,000. |
| core | — | `nodeParts(name, parts)`: a node drawn by its `toDOM` gives the parts in it (`data-slot`) what `nodeAttributes` give their names, as node views do | The to-do's box and text and the callout's icon and body take classes like every node view's parts. |
| extensions | a translated to-do box name came from its own node view | from `nodeAttributes` on `"checklist-box"`, drawn by `nodeParts` | One way a part is given attributes. |
| collaboration | `selectionAttrs(identity)`, `Activity.caret(identity, ownerDocument)` | `selectionAttrs(identity, state?)`, `Activity.caret(identity, ownerDocument, state?)` | The carets and selections drawn by the Yjs and Loro bindings take the look's classes too. |
| media, code-block | `file-link`, `file-progress`, `file-error`, `file-retry`, `file-remove`, `media-retry`, `media-remove`, `media-error-source` and `code-actions` had a slot and no attributes | each takes what `nodeAttributes` give its slot | Every part a node view draws is given attributes by its name. |
| tokens | `--editor-toc-depth` among the tokens the parts set, let through `check-css` by name | a group of its own, with no exception | Its one reader is the table of contents. |

### Round a13: the root's attributes as a facet, generic hooks in `/react`, one media toolbar

| Package | Before | After | Reason |
|---|---|---|---|
| core | (none); a look set the editable element's classes with `plugin.of(new Plugin({ props: { attributes } }))` | `contentAttributes`: a facet of `AttributesFor<EditorState>` for the editable element, fixed or read from the state, joined through ProseMirror's own `attributes` prop | View attributes are facets, as CodeMirror's `EditorView.contentAttributes` is; a look's root classes swap in a compartment like its node classes, and no copy of `editor-text.ts` writes a raw plugin. |
| core | an empty attribute (`"data-empty": ""`) from `nodeAttributes`, `decorationAttributes` or `setAttributes` was dropped | kept; only an empty `class` or `style` is | A boolean `data-*` attribute is written empty. |
| toolbar/react → react | `useCommandState`, `useMenuItems`, `CommandState`, `CommandButtonProps`, `MenuItemWithState` from `@editor-components/toolbar/react` | from `@editor-components/react` | They are the generic hooks every menu and button of your own is built on, not the toolbar's; one import path for each. |
| media/react | `useImageToolbar`, `useVideoToolbar`, `useImagePicker`, `useVideoPicker`, `useFilePicker`, `UseImageToolbar`, `UseImagePicker`, `UseVideoToolbar`, `UseVideoPicker`, `UseFilePicker` | removed: `useMediaToolbar("image")`, `useMediaPicker("video")`; the toolbar's `alt` and `setAlt` and the picker's `alt` are the image's | Each was `useMediaToolbar` or `useMediaPicker` with a fixed argument: two ways in. |
| media/react | `useMediaToolbar({ types })`, `useMediaPicker({ types })`, `UseMediaOptions` | `useMediaToolbar(kind?)`, `useMediaPicker(kind?)`, `MediaKind` (`"image"` or `["embed", "bookmark"]`) | The one argument is which blocks; a list written inline each render is the same dependency. |
| embed/react | `useEmbedToolbar`, `useEmbedPicker`, `UseEmbedToolbar` (`kind`, `url`, `provider`, `sized`, `convert`, `convertible`), `UseEmbedPicker` | removed: `useMediaToolbar(["embed", "bookmark"])` with `type`, `src`, `provider`, `convertsTo` and `convert`; `useMediaPicker("embed")` | The embed's extras are its media spec's (`provider`, `convertsTo`), so every media toolbar reads them the same way. `sized` had no reader. |
| media | (none) | `MediaBlockSpec.provider(state, node)`, `MediaBlockSpec.convertsTo(state, node, pos)` | Where a kind says who serves it and what else it can be shown as. |
| table-of-contents/react | `useHeadings()` | removed: `useEditorState(tableOfContents.headingsOf)` | It was `useEditorState` with a fixed reader that is already public. |
| core | `changeListener(key, select: (state) => T, listener, { source: (tr, before, after) })`; `isChangeCanceled(tr, key)`; a canceled change in a transaction that didn't edit refused the whole transaction, and a cancel applied the transaction twice | `changeListener(key, select: (value, state) => T, listener, { source: (tr, before, value) })`; `isChangeCanceled(tr, key, { value, next, before, after })`, `ProposedChange` | The plugin's `apply` tells the listeners what it is about to make of its value, so the transaction applies once and `cancel()` leaves out only that feature's change in every transaction: a click out of a `/` list whose close is canceled still moves the caret, as Base UI's cancel keeps a popup open and lets the press happen. |

#### The hooks

62 hooks are exported. The generic ones are in `@editor-components/react`; a feature's hook stays
only where it owns state or work no reader and command already give: React state (focus, hover, a
drag), an effect, a DOM measurement, a context, or a diagnostic. A hook that was a generic hook
with a fixed argument is gone.

| Group | Hooks | Why |
|---|---|---|
| Generic: state and commands (`/react`) | `useEditorState`, `useCommandState`, `useMenuItems`, `useCommand`, `useCommandEffect`, `useEditorView`, `useEditorDispatch` | Learn these first: a reader of the state, an item's state and button, a list's, and running a command. |
| Generic: extensions while mounted (`/react`) | `useExtension`, `useCompartment`, `useKeymap`, `useEffectListener`, `useFocusChange` | A component adds to, swaps or listens to the editor for as long as it is mounted. |
| Generic: context (`/react`) | `useMode`, `useEditable`, `usePhrase`, `useTextDirection`, `usePortalContainer`, `useCopy` | What every part reads: the mode, words, direction, where popups go. |
| Generic: node views (`/react`) | `useNodeProps`, `useNodeAttributes`, `useNodeParts` | A React node view's own node, and the attributes a look gives it and its parts. |
| Generic: building parts (`/react/utils`) | `usePart`, `useMergedRef`, `useLatest`, `useIsomorphicLayoutEffect`, `useValueStore`, `useStoreSlice` | Base UI's `render` and refs, for parts of your own. |
| Feature: popups and menus | `useAutocomplete`, `useCompletionList`, `useCompletionPreview`, `useEmojiMenu`, `useEmojiCompletions`, `useCodeLanguageMenu`, `useDatePicker`, `useLinkPopover`, `useLinkPreview`, `useMathEditor`, `useBubbleMenu`, `useBubblePlacement`, `useToolbar` | Each owns focus, hover timers, an anchor's measurement, or a list's mount, beside the editor state its plugin keeps. |
| Feature: blocks and their controls | `useMediaToolbar(kind?)`, `useMediaPicker(kind?)`, `useMediaBlock`, `useFileBlock`, `useCodeBlock`, `useTableControls`, `useColumnResize`, `useBlockHandle`, `useTableOfContents`, `useActiveHeading`, `useMermaidDiagram` | Hover, drags, an IntersectionObserver or the drawn DOM; one hook per control, with the kind as its argument. |
| Feature: documents and people | `useComposer`, `useAttachment`, `useMessage`, `useComments`, `useReview`, `useFind`, `usePageAttrs`, `usePageHeader`, `useCollaborators` | A context of their own (`Message.Root`, `Composer.Attachment`), React state (a cover being repositioned, a find field), or a diagnostic when the extension is missing. |
| Feature: readers with their own equality | `useCharacterCount`, `useSelectedBlocks` | `useEditorState` with a reader and an equality the caller would otherwise write (nested counts; a block range); kept so a count re-renders only when it changes. |
| Removed | `useImageToolbar`, `useVideoToolbar`, `useEmbedToolbar`, `useImagePicker`, `useVideoPicker`, `useFilePicker`, `useEmbedPicker`, `useHeadings` | Generic or media hooks with a fixed argument (above). |

### Round a14: parts without wrappers, part names from toDOM, kebab-case names

| Package | Before | After | Reason |
|---|---|---|---|
| core | `nodeParts(name, parts)`: a `NodeViewConstructor` that re-ran `toDOM` and put the parts' attributes on it, which react-prosemirror wrapped in a `<div>` that took the node's classes | `nodeParts(name, parts)` only names a node's parts (a facet keyed by node name, `nodePartsOf(state)`); the React binding draws each such node as a react-prosemirror node component, each part an element taking its attributes from `nodeAttributes` through a hook (`attributedNodeSpec`, as `attributedMarkSpec` is for marks). The constructor path is gone | No hand-written node views: React draws the node, so nothing wraps it, and the look's classes reach the to-do box, the callout icon and body, a list's marker and content. The plain prosemirror-view gets no part classes (React only). |
| core | `data-after="heading"` | `data-after="heading-2"`, a heading's level after its name | A look can space after a given level (`data-[after=heading-3]`); `data-[after^=heading]` is still "after any heading". |
| all | `data-node="math_block"`, `"checklist_item"`, `"toggle_list"`, … (snake_case) | `math-block`, `checklist-item`, `toggle-list` (kebab-case, as `data-in` and `data-after` are) | Tailwind reads `_` in a variant's value as a space, so `data-[node=math_block]` never matched. HTML with the old names is not read (pre-release, no migration). `check-data-attrs` fails a `data-[…=…_…]` variant. |
| code-block | `<pre><code>` | `<pre><code data-slot="code-text">`, `nodeParts("code_block", ["code-text"])` | Named in `toDOM`, so a look styles the code element itself in every view, `Editor.Static` and copied HTML. |
| media | each block's own `["figcaption", 0]` | `mediaBlock.caption` (`<figcaption data-slot="media-caption">`), and each media block's `nodeParts` | One caption spec for image, video, embed and bookmark; the look styles the caption, not the figure's children. |
| embed | a bookmark's `<a>` | `<a data-slot="bookmark-card">`, `nodeParts("bookmark", [card, title, url, description, icon, image])` | Every part a node draws is named in `toDOM`. |
| media/react, embed/react | the `<img>`, `<video>`, `<iframe>`, status `<progress>` and texts, and an embed's fallback had no part name; parts read the block's state from the root (`in-data-[status=…]`) | `media-image`, `media-video`, `embed-frame`, `media-progress`, `media-status-text`, `media-error-text`, `embed-unsupported-text`, `embed-unsupported-link`, `bookmark-url-text`; every part carries `data-selected` and `data-status`; `UseMediaBlock.part(slot, style?)` | Every element a node view draws is a named part a look classes by itself, with the block's state on it, as Base UI parts carry theirs. |
| media | (none) | `MediaBlockSpec.parts` (the parts its `toDOM` draws: `media-image`, `media-video`, `embed-frame`, `file-link`), written as `data-slot` in `toDOM` | `nodeParts` reaches the same elements in `Editor.Static` and copied HTML. |
| extensions/flat-list | prosemirror-flat-list's `.list-marker`, `.list-content` | also `data-slot="list-marker"`, `"list-content"`, and `nodeParts("list", …)` | Drawn without a wrapper and classed by name. The looks still reach them by class; moving those rules is the next round's. |
| extensions/focus-mode | the root styled `:not([data-focused])` blocks | the unfocused blocks carry `data-faded` and the decoration `"faded"`'s attributes (`decorationAttributes.of({ faded })`) | A look gives faded blocks classes of their own, so the root's class list doesn't hold them. |
| table/react | `UseTableControls.can(command)`, `run(command)` | `lineItems(items: TableLineItem[])`: `MenuItem`s for `useMenuItems`, each offered only where it applies; `TableLineItem` | The row and column menu was a fixed list of commands with a hand-written `can`/`run`; it is an item list like every other menu. |
| toolbar/react | a docked bubble toolbar could cover the selection | `useBubblePlacement` adds the dock's height to the view's bottom `scrollMargin` while docked, and scrolls the selection clear | No API change; the selection is never under the dock on a phone. |

#### Hooks reviewed for item lists

| Hook | Kept or changed | Why |
|---|---|---|
| `useTableControls` | changed: `can`/`run` → `lineItems` | Its menu was a fixed list of line commands. The hook stays for hover, drags and the menu's anchor. |
| `useMediaToolbar` | kept | Its actions take arguments (an alignment, a share, alt text) and act on the hovered block, not the selection; the hook owns hover and the frame's anchor. |
| `useCodeBlock` | kept | A node view's context: copy keeps a "Copied" state, and each action is for its own block's position, not the selection. |
| `useFileBlock` | kept | A node view's context, with upload progress and retry state. |
| `usePageHeader` | kept | Cover repositioning is React state. |

### Round a15: extension arrays, a configurable basicSetup, readers with their equality

| Package | Before | After | Reason |
|---|---|---|---|
| core | `union(...extensions)`; `Extension` an opaque interface | removed: `Extension` is an opaque value or an array of extensions, nested at any depth (`[basicSetup(), table()]`); `Prec`, `compartment.of` and every place an extension is taken accept an array | One way to combine extensions, CodeMirror's: an array. User code never imports a combinator, and a feature that leaves a part out writes `[]`. |
| core | features' inferred return types | every exported feature is typed `: Extension` | A feature's value is opaque; that it is an array inside is not its contract. |
| react | `Editor.Root`'s, `Editor.Static`'s and `Message.Root`'s `extension` | `extensions` (the one prop name, wherever an editor or a drawn document takes its configuration) | Named for what it is given, a list, as CodeMirror's `EditorState.create({ extensions })` and Tiptap's `useEditor({ extensions })`. The registry's `PageEditor`, `PagePreview` and `ChatThread` take `extensions` too. |
| react | `react/extension-changed`: a warning when `Editor.Root` was given a new `extension` | `react/schema-changed`: only a new `schema` warns; `extensions` is read once, as `defaultContent` is | An array written in place (`extensions={[basicSetup(), table()]}`) is new every render; it is read once on mount, as React's `defaultValue` is, without a warning. A schema is made once by the app, so a new one is still worth saying. `check-extension-props` now checks only drawn documents (`Editor.Static`, `Message`), whose schema is shared by identity. |
| basic | `basicSetup()`, no options: copy its thirty features to change one | `basicSetup(options?: BasicSetupOptions)`: each feature by its extension's name takes its options or `false` (`{ codeBlock: false, heading: { levels: 3 } }`); `flatList` (`true` or its options) in place of the nested lists; `placeholder` (text or options), off by default | Tiptap's StarterKit: a first editor tunes the bundle rather than copying it. The page (`pageSetup`) and the message box (`message()`) re-listed it with forty imports; each is now `basicSetup({ … })` and its extras. Naming rule R18 says so. When the quote takes `> `, the toggle list's trigger is none, which the page computed itself. |
| test-utils | `flatListSetup()` | removed: `basicSetup({ flatList: true })` | The copy the old rule asked for. |
| core | a reader was a bare `(state) => T`, and each part passed its own `equal` | `Reader<T>`: `(state) => T` with an optional `equal`, which `useEditorState(read)` uses when no `equal` is given | The feature knows when two of its values are the same; every part that read it repeated that. |
| core | — | `Popup<T>`: `{ open: Reader<T \| null>, close: Command, anchor? }`, a popup a plugin opens at a node | The spec `usePopup` reads, so a feature's popup is plugin state with one React reader. |
| react | `useNodeProps()`, `useNodeAttributes(name, node)`, `useNodeParts(node)` | `useNodeView()`: the node view's `nodeProps`, with `attrs(name?)` and `part(slot, style?)` | Three hooks for one node view; the node is the one in context, so passing it again was noise. |
| react | `useCompartment(compartment, extension)` | `useExtension(extension, { compartment })` | One hook for an extension a component holds, added or swapped. |
| react | `useCommandEffect(make, deps)` | removed: react-prosemirror's `useEditorEffect((view) => command(view.state, view.dispatch), deps)` | A wrapper over the binding's own effect, which already runs after commit on a mounted view. |
| react | `useMode()`, `useEditable()` | removed: `useEditorState(modeOf)`, `useEditorState(mode.isEditable)`; `Editor.Static` draws in the `"view"` mode, so they read the same there | Readers, not hooks. |
| react | `useTextDirection`, `usePortalContainer`, `useEditorDispatch`, `useCopy` from `@editor-components/react` | from `@editor-components/react/utils`, the kit for parts of your own | What a part's author needs, not what an editor's user does: the main entry lists the hooks a page uses. |
| react | — | `usePopup(popup)`: `{ open, target, anchor, close, popupProps, partProps }` | One hook for a feature's popup at a node, replacing one per feature. |
| react | `useFocusChange`, `useKeymap` | kept | Focus is the view's, not the state's, so it has no reader or effect to listen to; `useKeymap` calls the latest render's handlers, which a stable `keymap.of` extension can't without reconfiguring each render. |
| code-block | `useCodeLanguageMenu({ languages, onPick })` → `{ open, language, languages, pick, close, anchor }` | `usePopup(codeBlock.languageMenu)`; `codeBlock.pickLanguageAt(pos, language, source?)`; `codeBlock.offeredLanguages(languages, language)` | The menu is plugin state with one reader; picking is a command, not a hook's rule. |
| mentions | `useDatePicker()` → `{ open, value, locale, setDate, change, close, anchor, popupProps, partProps }` | `usePopup(dateMentions.picker)`; `dateMentions.setDate(value, target.pos)`; `useEditorState(dateMentions.localeOf)`; `data-popup-part` replaces `data-date-picker-part` | One popup hook for every feature; the picker's edits were already commands. |
| mentions | `dateMentions.pickerOf` a bare function | a `Reader` with its own `equal` | Parts reading it needed no equality of their own. |
| math | `useMathEditor()`, `UseMathEditor`, `MathCloseOptions` | `usePopup(math.editor)` (target `{ pos, latex, block, … }`); `math.setLatex`, `math.closeTo(exit)` | The parts keep an internal hook for KaTeX's error; the public surface is the popup and the commands. |
| media | `useMediaPicker(kind?)` → `{ open, type, pos, replacing, src, alt, accepts, submit, upload, close, anchor }` | `usePopup(mediaBlock.picker(kind?))` (target `{ pos, type, src, replacing, alt }`); `mediaBlock.setLink(url, { pos, attrs })`; `mediaBlock.replace(view, file, pos, attrs)` | Submitting and uploading are the feature's own commands; `accepts` had no caller. |
| media | `mediaBlock.replace(view, file, pos?)` | `mediaBlock.replace(view, file, pos?, attrs?)`; a picker open on the block is closed and the block selected in the same change | What the picker hook did before an upload now lives with the upload. |
| core | — | `Popup<T>` takes `requires?: { extension, has }`; `usePopup` throws `react/popup-missing-extension` without it | A popup drawn without its feature says so, as `useDatePicker` did. |
| character-count | `useCharacterCount()` from `/react` | removed, with the `/react` entry: `useEditorState(characterCountOf)`, a reader with its own equality | Only a reader plus an equality. |
| block-selection | `useSelectedBlocks()`, `UseSelectedBlocks` from `/react` | removed, with `/react`: `selectedBlocksOf` (reader) and `SelectedBlocks` from the root entry | Only a reader. |
| collaboration | `useCollaborators()` from `/react`, which threw without cursors | removed, with `/react`: `useEditorState(collaborationCursors.collaboratorsOf)`, null without cursors; diagnostic `collaboration/missing-cursors` removed | Only a reader. |
| page | `usePageAttrs()`, `UsePageAttrs` | removed: `useEditorState(pageAttrsOf)` and `pageAttrs.set`; `UsePageHeader` lists `set` and `editable` itself | A reader plus one bound command. |
| comments | `useComments()`, `UseComments`, `CommentRangeWithAnchor` from `/react` | removed, with `/react`: `useEditorState(commentsOf)`, `rangeAnchor(view, c)`, `comments.setActive` and `comments.remove` | A reader plus bound commands. |
| comments | the active comment set only by a click | also by moving the cursor by key or typing; new `comments.openThread` (Alt-Enter) and event `comments.threadOpened` | Bug bash 8 P1-1: a thread reachable by keyboard at any width. |
| review | `useReview()`, `UseReview`, `ReviewItem` | removed: readers `review.changesOf`, `review.currentChangeOf` and `review.isShown`, commands through `useCommand()`; `/react` keeps `changeAnchor(view, change)` | A reader plus seven bound commands. |
| toolbar | `useBubblePlacement(anchors, options)`, `BubblePlacementResult`, `UseBubblePlacementOptions` | `useBubbleMenu({ show, placement, offset, dock })` returns `position` (`BubblePosition`); `popupProps.ref` measures the popup; `BubblePlacementOptions` | Two hooks for one toolbar, and the refs no longer need merging. |
| media | `useFileBlock()`, `UseFileBlock` | `useMediaBlock().file: BlockFile \| null` (name, size, `sizeLabel`, `href`, `download`, `rename`) | One block context, not two. |
| find, code-block, autocomplete, emoji, table-of-contents, composer, message, mermaid | `useFind`, `useCodeBlock`, `useCompletionPreview`, `useCompletionList`, `useEmojiCompletions`, `useEmojiMenu`, `useActiveHeading`, `useAttachment`, `useMessage`, `useMermaidDiagram` | kept | Each holds React UI state, a DOM measurement or a part's context, not only a reader: `useFind` owns its field's ref and focus, `useCodeBlock` the Copied timer, `useCompletionPreview` measures the highlighted row, `useCompletionList` is shared with emoji across packages, and `useActiveHeading` serves an outline outside any block, where `useNodeView` throws. |
| react/utils | `useLatest`, `useMergedRef`, `useIsomorphicLayoutEffect`, `useValueStore`, `useStoreSlice` | kept, in `/utils` | Registry files the user owns import them, and so do other packages; `/utils` is the parts kit, off the main entry. |
| table | root `table()` drew tables with prosemirror-tables' `TableView` subclass | root `table()` is schema, keys, plugins and commands; `table()` from `/react` adds `table.views`, node components `TableView` and `TableRowView`, widths through `updateColumnsOnResize` | React draws through react-prosemirror; no hand-written node-view constructor. |
| table | `tablePreviewWidget` facet; `TablePreviewPart`; previews drawn as widgets | removed; the table's view draws previewed cells and rows (`tablePreviewParts`) | The widgets worked around react-prosemirror's wrapper. |
| table | `TableAnchor = VirtualAnchor` from React | `TableAnchor`, an interface of the same shape in the root's geometry; drag geometry in `table/src/dom.ts` | Geometry has no React. |
| core | — | `PointerHover<T>`, `PointerHoverSpec<T>`, `PointerPoint` | One hover tracker for the block handle, media and table controls. |
| core | diagnostic `table/invalid-colwidth` | removed | Its only check left with the old view. |
| table, extensions | selected cells only `.selectedCell`; `.column-resize-handle`; `.resize-cursor`; flat list `.prosemirror-flat-list` | add `data-cell-selected`, `[data-slot=column-resize-handle]`, `data-column-resizing`, `data-node="list"` | Looks select parts by name, not by class. |
| link-popover | the field's submit rules lived in `useLinkPopover` | `linkPopover.submit(value): Command` (an address links, normalized; empty unlinks; else it fails); the preview's state machine in the package core | The rule is the editor's, not React's. |
| media | `MediaResizeSide` from `/react` only; resize math in the hook | also from `@editor-components/media`; the math is pure functions in the package core | It is geometry, not React. |
| core | `redescribeDoc` (internal export) | removed; it lives in the React binding (`react/src/content/redescribe.ts`) | A react-prosemirror workaround belongs with the binding that needs it. |
| core | `PointerHover` | adds `byTouch` | A look keeps a part off the line a finger will tap next. |
| block-handle | `BlockHover { get, subscribe }`; `UseBlockHandle` | `BlockHover.byTouch`; `UseBlockHandle.touch`; the drag image a copy at 0.4 opacity, offset (-20, 20); a 70 px edge zone scrolls from about 60 to 1500 px/s | The handle says a tap showed it, so a look draws it off the text (bug bash 8 P2-5); drags feel as Notion's. |
| extensions | — | `nestAt(doc, pos)` from `drop-indicator`; a nested drop indents 32 px a level; the block it nests in gets `data-drop-target` | A nested drop is indented a fixed step and its block can be tinted by a look. |
| core | read-only modes refused input with no `beforeinput` but left it drawn | the text is put back; a `role=checkbox` in the text gets `aria-readonly` | Bug bash 8 P2-3 and P2-4. |

<!-- a15-more -->

### Round a16: one way to the view's attributes, slices read as slices, no private tier

| Package | Before | After | Reason |
|---|---|---|---|
| core, extensions, autocomplete, toolbar, page, table | plugins set the editable element's attributes with their own `props: { attributes }`, and a few wrote `classList` | `contentAttributes.of(...)` in each, and node and mark attributes through `nodeAttributes`, `markAttributes` and `nodeParts`; `scripts/check-view-attributes.mjs` fails a new `attributes` prop, `classList` or `className =` in a package | One way to put attributes on the view, so a look sees them all in one place. |
| extensions | the gap cursor `.ProseMirror-gapcursor` | `[data-slot=gap-cursor]` | A part, named as the others are. |
| autocomplete | — | `completionAttributes`, the text's `aria-autocomplete`, `aria-controls` and `aria-activedescendant` | Part of `completing`, through `contentAttributes`. |
| table | `.resize-cursor`, `.column-resize-dragging`, `.column-resize-handle`; a table in a wide editor kept its first width, so a border dragged moved the other way | `data-column-resizing`, `[data-slot=column-resize-handle]`; the table keeps the widths `updateColumnsOnResize` gives it (`COLUMN_WIDTH`, 100 px a column without one) | Bug bash 9 P1: a drag by d changes the column by d. |
| markdown | `markdown.parse(text)` for a paste, so `# Heading` at the top of a pasted slice became the page's title | `markdown.parseSlice(text): Slice`, which runs no document rules (front matter, the page title) | A paste is a slice, never a document. |
| core | — | `Facet.computeN(deps, get)`: any number of inputs from other facets | A feature reads another's options (the heading levels) rather than repeating them. |
| extensions | — | `heading.maxLevel`, the highest level the headings take | `collapsibleHeading` offers a toggle heading only for those, so `basicSetup({ heading: { levels: [1, 2] } })` makes no toggle heading 3 (bug bash 9 P1). |
| basic | a feature built on one left out stayed, and made an invalid schema | `collapsibleHeading` goes with `heading: false`, `collapsibleList` with `list: false` | Nothing a menu offers makes what the setup left out. |
| page | the scroll margin scrolled the window too when the page was embedded in a box | it scrolls only the nearest scroll container | An embedded page never moves the window. |
| extensions | a list item dropped before an item's first line made an item that starts with a nested list | `drop-indicator` offers no drop before the line of a node whose content starts with a textblock | Notion can't reach that state, so neither can a drag. |
| core | `Command.sequence` asked each command of the state it started from; `insertNode` said yes anywhere | a sequence's dry run runs each step but the last on a throwaway state and asks the last of what they left; `insertNode` applies where the node, or a block around the selection, holds it | A dry run says what running the command does (`test/dry-runs.test.ts` holds every exported command to it). |
| extensions | `textAlign.set` acted on any textblock with an `align` attribute (an image's), and threw | only on the types given to `textAlign` | Found by the same test. |
| core | 45 root exports marked `@internal` and left out of the published types: `changedMapping`, `changedNodes`, `changedRanges`, `mapPos`, `mapPosOrNull`, `effectsIn`, `imeCompositionOf`, `skipHistory`, `skipsHistory`, `isDirectEdit`, `positionFinderOf`, `ArrowDirection`, `arrowIsForward`, `directionOf`, `isComposing`, `isComposingKey`, `isDOMElement`, `isDOMNode`, `coordsAtPosOrNull`, `posAtDOMOrNull`, `ScrollerOptions`, `scrollerOf`, `watchCompositions`, `addAttrs`, `sameFor`, `blockMark`, `rewrite`, `copyTransaction`, `changeDetails`, `formatFileSize`, `isInCode`, `leafText`, `pasteOneLine`, `randomId`, `textSlice`, `translate`, `EditorErrorOptions`, `editorError`, `logWarning`, `ariaKeyShortcuts`, `insertParagraph`, `InsertParagraphOptions`, `selectedNodes`; `flushDOM`, `readMutations` | published from the root; `flushDOM` and `readMutations` from `core/binding` only | The packages' own extensions are written with them, so yours can do what the built-ins do. The private tier is gone; the one module that reaches into prosemirror-view (`view-internals.ts`) is re-exported by `core/binding` alone. |
| react | `useCommand()` always gave the text its focus back; the registry's menus kept a `useRun` of their own that didn't | `useCommand({ focus: false })`, `UseCommandOptions` | A menu that returns the focus itself runs commands the one way. Registry: `useRun` is gone from `block-menu-sections` and its styles. |
| react/utils | `shallowEqual`, `useIsomorphicLayoutEffect`, `useLatest`, `useMergedRef`, `SetRef`, `useValueStore`, `useStoreSlice`, `ValueStore` | not exported. The packages share them through `@editor-components/react-internal`, a private workspace package each build bundles (`check-deps` holds it to `devDependencies`); refs merge with react-prosemirror's `useMergedDOMRefs` | React helpers that know nothing of editors aren't this library's API. `/utils` keeps what parts of your own are built with: `usePart`, `mergePartProps`, `slotAttribute`, `stateAttributes`, `defaultAction`, `preventable`, `skipsEditorHandler`, `useCopy`, `useTextDirection`, `usePortalContainer`, `useEditorDispatch`. Registry: its files use React's `useLayoutEffect` and a ref for the latest props, and drop the `shallowEqual` arguments. |
| react | `useEditorState(read)` compared values with `Object.is` unless given `equal` | shallowly: two arrays of the same items, or two plain objects of the same fields, are the same value; a reader's own `equal`, or one passed, still wins | A reader that returns a few fields or a list re-renders only when one changes, with no equality to import. |
| block-handle | edge auto-scroll measured the window's edges and scrolled the nearest scroller, so a page in a box scrolled only once the pointer neared the window's edge | the zone is 70 px in from the edges of what scrolls, where it shows in the window, the speed rising toward the edge; its own `scrollerOf` is gone for core's | Bug bash 9: an embedded page scrolls from its box's edges. Registry: `find-bar`'s own `scrollerOf` is core's. |
| extensions | `nestAt(doc, pos)` → `{ pos, depth }`; a nested drop line started `depth × 32` px in from the outermost block | `nestAt(doc, pos)` → the position of the block a drop nests in; the line starts 32 px in from that block | A step in from the block it goes into, however deep, as Notion draws it. |
| extensions | blocks held over themselves showed the nearest line elsewhere, or a nest line and tint | nothing shows, and a drop there leaves them be | Bug bash 9: a drop on itself offers no move. |
| extensions | Tab on a paragraph under a paragraph did nothing | with flat lists and `blockKeys({ tabNests })`, the two become a plain item, the paragraph's line with the block under it; Shift+Tab undoes it | Notion's text holds its children (bash 8 #6, bash 9). |
| block-handle | — | `UseBlockHandle.popupProps["data-touch"]` while a finger showed the handle | A look gives its buttons a 44 px target on touch without moving them. Registry: `block-handle`'s buttons take a 44 px tap above the line. |

## Frozen surface

The public API at the freeze. A name below changes only with a major version. Everything marked
`@internal`, and every module no `exports` entry names, is not API.

- **Features**: one bare-noun function per entry (`heading()`, `history()`, `find()`), with its
  commands, readers, effects and Markdown rules as members (`heading.toggle`, `history.isolate`,
  `find.open`, `bold.markdown`). Every shortcut a feature binds is a member that is a
  `Command.Named`, moved with `.keys(keys)`.
- **Facets** are named for one input (`markdownRule`, `completionSource`); plural only for a record
  keyed by name (`nodeSpecs`, `markSpecs`, `nodeViews`, `nodeComponents`, `markComponents`,
  `phrases`).
- **React**: per package, a part namespace (`Find`, `BlockHandle`, `Composer`), the `use<Part>` hook
  it is built from, and the views of its nodes; `@editor-components/react`'s `Editor` parts and hooks.

Every entry and the names it exports, from the API snapshots:

<!-- frozen-surface: written by scripts/gen-frozen.mjs from the API snapshots -->

103 entries: 384 values and 360 types.

| Entry | Names |
|---|---|
| `@editor-components/autocomplete` | `CompletionContext`, `autocompletion`, `autocompletionOf`, `completionSource`, `AutocompletionListeners` (type), `AutocompletionOptions` (type), `Completion` (type), `CompletionListOptions` (type), `CompletionOption` (type), `CompletionResult` (type), `CompletionSection` (type), `CompletionSource` (type), `CompletionState` (type), `LabelMatch` (type), `LabelMatchRanges` (type) |
| `@editor-components/autocomplete/react` | `parts as Autocomplete`, `useAutocomplete`, `useCompletionList`, `useCompletionPreview`, `CompletionGroup` (type), `CompletionPreview` (type), `UseAutocomplete` (type), `UseAutocompleteOptions` (type), `UseCompletionListOptions` (type), `UseCompletionPreviewOptions` (type) |
| `@editor-components/basic` | `basicSetup`, `BasicSetupOptions` (type) |
| `@editor-components/block-handle` | `blockHandle`, `blockHandleOf`, `BlockHandleState` (type), `BlockHover` (type) |
| `@editor-components/block-handle/react` | `parts as BlockHandle`, `useBlockHandle`, `UseBlockHandle` (type) |
| `@editor-components/block-ids` | `blockIds`, `BlockIdsOptions` (type) |
| `@editor-components/block-selection` | `BlockSelection`, `blockSelection`, `isBlockSelection`, `keepBlockSelection`, `selectedBlocksOf`, `BlockSelectionOptions` (type), `SelectedBlocks` (type) |
| `@editor-components/character-count` | `characterCount`, `characterCountOf`, `CharacterCount` (type), `CharacterCountOptions` (type), `CharacterCountState` (type) |
| `@editor-components/code-block` | `codeBlock`, `CodeBlockOptions` (type), `CodeLanguage` (type), `CodeLanguageMenu` (type) |
| `@editor-components/code-block/react` | `parts as CodeBlock`, `CodeBlockHeader`, `codeBlock`, `useCodeBlock`, `CodeBlockViewsOptions` (type), `UseCodeBlock` (type) |
| `@editor-components/code-highlights` | `codeHighlights`, `cssVariablesTheme`, `CodeHighlighter` (type), `CodeHighlightsOptions` (type), `CodeLexer` (type), `CodeTheme` (type), `CodeToken` (type) |
| `@editor-components/code-highlights/languages` | `loadLanguage` |
| `@editor-components/collaboration` | `collaborationCursors`, `CollaborationCursorsOptions` (type), `Collaborator` (type), `CollaboratorIdentity` (type) |
| `@editor-components/collaboration/yjs` | `yjsSync`, `YjsCursorsOptions` (type), `YjsSyncOptions` (type), `YjsUndoOptions` (type) |
| `@editor-components/collaboration/loro` | `loroSync`, `LoroCursorsOptions` (type) |
| `@editor-components/collaboration/automerge` | `automergeSync`, `AutomergeCursor` (type), `AutomergeCursorPresence` (type), `AutomergeCursorsOptions` (type), `AutomergeDocHandle` (type), `AutomergePresence` (type), `AutomergePresenceEvent` (type), `AutomergeSyncOptions` (type) |
| `@editor-components/columns` | `columns`, `ColumnDrop` (type), `ColumnSide` (type), `ColumnWidthsPreview` (type), `PlaceBesideOptions` (type) |
| `@editor-components/columns/react` | `useColumnResize`, `ColumnGap` (type), `UseColumnResize` (type) |
| `@editor-components/comments` | `comments`, `commentsOf`, `CommentAnchor` (type), `CommentRange` (type), `CommentsOptions` (type), `CommentsState` (type) |
| `@editor-components/composer` | `composer`, `composerOf`, `Attachment` (type), `AttachmentFile` (type), `AttachmentFiles` (type), `ComposerHandlers` (type), `ComposerOptions` (type), `ComposerSettings` (type), `ComposerState` (type), `PasteAsAttachmentOptions` (type), `ResolvedComposerSettings` (type), `SendRule` (type), `SentAttachment` (type), `SentMessage` (type), `UploadProgress` (type) |
| `@editor-components/composer/react` | `composer as Composer`, `useAttachment`, `useComposer`, `UseAttachment` (type), `UseComposer` (type) |
| `@editor-components/core` | `Command`, `Compartment`, `Facet`, `PointerHover`, `Prec`, `StateEffect`, `ViewPlugin`, `addAttrs`, `announce`, `announcement`, `ariaKeyShortcuts`, `arrowIsForward`, `attributesOf`, `attrsReader`, `blockMark`, `blockTypeItem`, `changeDetails`, `changeListener`, `changedMapping`, `changedNodes`, `changedRanges`, `clearFormatting`, `commandItem`, `contentAttributes`, `coordsAtPosOrNull`, `copyTransaction`, `correction`, `createState`, `decorationAttributes`, `decorationAttributesOf`, `deleteBackward`, `deleteForward`, `directionOf`, `editorError`, `effectListener`, `effectsIn`, `enter`, `fileDropHandler`, `filePasteHandler`, `formatFileSize`, `imeCompositionOf`, `indent`, `inputRule`, `insertNode`, `insertParagraph`, `isActive`, `isChangeCanceled`, `isComposing`, `isComposingKey`, `isDOMElement`, `isDOMNode`, `isDirectEdit`, `isInCode`, `keymap`, `leafText`, `logWarning`, `mapPos`, `mapPosOrNull`, `markAttributes`, `markAttributesOf`, `markItem`, `markSource`, `markSpecs`, `menuItemKeys`, `menuItemState`, `mode`, `modeOf`, `nodeAttr`, `nodeAttributes`, `nodeContext`, `nodeParts`, `nodeSpecs`, `nodeViews`, `outdent`, `parseContent`, `pasteOneLine`, `phrase`, `phrases`, `plugin`, `posAtDOMOrNull`, `positionFinderOf`, `randomId`, `redo`, `requestMeasure`, `resolveAttributes`, `rewrite`, `sameFor`, `scrollerOf`, `selectedNodes`, `setAttributes`, `setBlockType`, `setContent`, `skipHistory`, `skipsHistory`, `sourceOf`, `textSlice`, `toggleBlockType`, `toggleMark`, `toggleWrap`, `transactionListener`, `translate`, `undo`, `watchCompositions`, `wrapItem`, `ArrowDirection` (type), `AttributesFor` (type), `AttrsOf` (type), `ChangeDetails` (type), `ChangeListener` (type), `ChangeListenerOptions` (type), `ChangeReason` (type), `ChangeSource` (type), `Content` (type), `CreateStateOptions` (type), `DiagnosticCode` (type), `DiagnosticCodes` (type), `EditorDiagnostic` (type), `EditorError` (type), `EditorErrorOptions` (type), `EditorMode` (type), `Extension` (type), `ExtensionContext` (type), `FileDropContext` (type), `FileHandler` (type), `FilePasteContext` (type), `InsertParagraphOptions` (type), `KeyBindings` (type), `MeasureRequest` (type), `MenuItem` (type), `MenuItemOptions` (type), `MenuItemState` (type), `ModeOptions` (type), `NodeAttrSpec` (type), `Phrases` (type), `PointerHoverSpec` (type), `PointerPoint` (type), `Popup` (type), `ProposedChange` (type), `Reader` (type), `ScrollerOptions` (type), `TransactionListener` (type), `TransactionUpdate` (type), `ViewAttributes` (type) |
| `@editor-components/core/binding` | `addTransactionListener`, `applyDispatch`, `attributedMarkSpec`, `attributedNodeSpec`, `carryOver`, `componentsOf`, `copyMeta`, `correctTransaction`, `dispatchTransaction`, `flushDOM`, `hasMarkComponents`, `historyTransaction`, `isHistoryTransaction`, `isOwnUndoEvent`, `isRemoteTransaction`, `keepsBlockMarks`, `keptPosition`, `markComponents`, `nodeComponents`, `nodeMarksAsAttrs`, `nodePartsOf`, `ownUndoEvent`, `positionFinder`, `readMutations`, `rebaseTransaction`, `recordTransactions`, `remoteEffect`, `remoteTransaction`, `resolveExtension`, `settle`, `textDirection`, `withNodeMarks`, `AppliedDispatch` (type), `ApplyDispatchOptions` (type), `ComponentTypes` (type), `Components` (type), `Direction` (type), `KeptPosition` (type), `MarkComponent` (type), `NodeComponent` (type), `ResolveExtensionOptions` (type), `ResolvedExtension` (type) |
| `@editor-components/core/serialize` | `htmlOf`, `textOf`, `HTMLOptions` (type) |
| `@editor-components/embed` | `embed`, `embedProvider`, `BookmarkAttrs` (type), `BookmarkFetcher` (type), `BookmarkMetadata` (type), `EmbedAttrs` (type), `EmbedBlockAttrs` (type), `EmbedMatch` (type), `EmbedOptions` (type), `EmbedProvider` (type) |
| `@editor-components/embed/react` | `BookmarkView`, `EmbedView`, `embed`, `EmbedViewsOptions` (type) |
| `@editor-components/emoji` | `emoji`, `emojiCompletions`, `EmojiCompletion` (type), `EmojiCompletionsOptions` (type), `EmojiKeywords` (type), `EmojiMatch` (type), `EmojiOptions` (type), `EmojiRank` (type) |
| `@editor-components/emoji/react` | `EmojiPicker`, `useEmojiCompletions`, `useEmojiMenu`, `EmojiSuggestionsValue` (type), `UseEmojiCompletionsOptions` (type), `UseEmojiMenuOptions` (type) |
| `@editor-components/extensions/base-keymap` | `baseKeymap` |
| `@editor-components/extensions/block-actions` | `blockActions`, `BlockRange` (type), `MovedBlocks` (type) |
| `@editor-components/extensions/block-keys` | `blockKeys`, `BlockKeysOptions` (type) |
| `@editor-components/extensions/block-types` | `activeBlockTypeOf`, `blockItemOf`, `blockItemsOf`, `blockType`, `blockTypesOf`, `hasTitle`, `setBlockTypeKeepingAttrs`, `turnInto`, `turnIntoRule`, `BlockType` (type), `TurnIntoOptions` (type) |
| `@editor-components/extensions/block-width` | `blockWidth`, `BlockWidth` (type), `BlockWidthOptions` (type) |
| `@editor-components/extensions/blockquote` | `blockquote`, `BlockquoteOptions` (type) |
| `@editor-components/extensions/bold` | `bold`, `BoldOptions` (type) |
| `@editor-components/extensions/callout` | `callout`, `CalloutAttrs` (type), `CalloutOptions` (type) |
| `@editor-components/extensions/checklist` | `checklist` |
| `@editor-components/extensions/click-below` | `clickBelow`, `ClickBelowOptions` (type) |
| `@editor-components/extensions/clipboard` | `clipboard`, `ClipboardOptions` (type), `PasteSource` (type), `PasteSourceParsers` (type), `PasteSourceReader` (type), `PasteSources` (type), `PastedBlock` (type), `PastedBlockContext` (type), `PastedBlockParser` (type), `PastedInlineParser` (type), `PlainText` (type), `TableText` (type) |
| `@editor-components/extensions/clipboard/block-json` | `blockJSON`, `JSONBlock` (type), `JSONBlockContext` (type) |
| `@editor-components/extensions/code` | `code` |
| `@editor-components/extensions/collapsible-heading` | `collapsibleHeading` |
| `@editor-components/extensions/collapsible-list` | `collapsibleList`, `CollapsibleListOptions` (type) |
| `@editor-components/extensions/color` | `color`, `resolveColor`, `ColorAttrs` (type), `ColorKind` (type), `ColorOptions` (type), `ColorResolver` (type), `Palette` (type), `PaletteEntry` (type), `PaletteValue` (type), `PastedColorResolver` (type), `PickedColor` (type) |
| `@editor-components/extensions/doc` | `doc` |
| `@editor-components/extensions/drop-indicator` | `blockDrop`, `dropIndicator`, `nestAt` |
| `@editor-components/extensions/flat-list` | `flatList`, `FlatListOptions` (type), `ItemKind` (type), `ListKind` (type) |
| `@editor-components/extensions/focus-mode` | `focusMode`, `FocusModeOptions` (type) |
| `@editor-components/extensions/folding` | `folding` |
| `@editor-components/extensions/gap-cursor` | `gapCursor` |
| `@editor-components/extensions/hard-break` | `hardBreak` |
| `@editor-components/extensions/heading` | `heading`, `HeadingOptions` (type) |
| `@editor-components/extensions/history` | `history`, `HistoryOptions` (type) |
| `@editor-components/extensions/horizontal-rule` | `horizontalRule` |
| `@editor-components/extensions/composition-span` | `compositionSpan` |
| `@editor-components/extensions/inactive-selection` | `inactiveSelection` |
| `@editor-components/extensions/invisible-characters` | `invisibleCharacters`, `InvisibleCharacter` (type), `InvisibleCharactersOptions` (type) |
| `@editor-components/extensions/italic` | `italic`, `ItalicOptions` (type) |
| `@editor-components/extensions/link` | `link`, `LinkOptions` (type), `LinkRange` (type), `PasteLinkChoice` (type), `PastedLink` (type), `SafeURLOptions` (type), `SetLinkOptions` (type) |
| `@editor-components/extensions/list` | `list` |
| `@editor-components/extensions/markdown-marks` | `markdownMarks`, `MarkdownMarksOptions` (type) |
| `@editor-components/extensions/paragraph` | `paragraph` |
| `@editor-components/extensions/placeholder` | `placeholder`, `PlaceholderOptions` (type) |
| `@editor-components/extensions/selection-sync` | `selectionSync` |
| `@editor-components/extensions/strike` | `strike` |
| `@editor-components/extensions/subscript` | `subscript` |
| `@editor-components/extensions/superscript` | `superscript` |
| `@editor-components/extensions/text-align` | `textAlign`, `Alignment` (type), `TextAlignOptions` (type) |
| `@editor-components/extensions/trailing-node` | `trailingNode`, `TrailingNodeOptions` (type) |
| `@editor-components/extensions/typography` | `typography`, `TypographyOptions` (type), `TypographyRule` (type) |
| `@editor-components/extensions/underline` | `underline` |
| `@editor-components/find` | `find`, `findOf`, `FindListeners` (type), `FindMatch` (type), `FindQuery` (type), `FindState` (type) |
| `@editor-components/find/react` | `parts as Find`, `useFind`, `UseFind` (type) |
| `@editor-components/link-popover` | `linkPopover`, `linkPopoverOf`, `LinkEditorHost` (type), `LinkPopoverOptions` (type), `LinkPopoverState` (type), `LinkPreviewTarget` (type) |
| `@editor-components/link-popover/react` | `parts as LinkPopover`, `useLinkPopover`, `useLinkPreview`, `UseLinkPopover` (type), `UseLinkPreview` (type), `UseLinkPreviewOptions` (type) |
| `@editor-components/markdown` | `Markdown`, `looksLikeMarkdown`, `markdown`, `markdownCopy`, `markdownOf`, `markdownPaste`, `markdownSlice`, `streamMarkdown`, `MarkdownPasteOptions` (type), `MarkdownStream` (type) |
| `@editor-components/markdown/rules` | `closedBefore`, `closingToken`, `container`, `delimiterFlanks`, `formatAttrs`, `htmlElement`, `htmlTag`, `inlineMarkdown`, `leafContainer`, `markdownRule`, `parseAttrs`, `skipBlankLine`, `tokenAttrs`, `writeContainer`, `AttrValue` (type), `Flank` (type), `FrontMatterRule` (type), `HTMLElementOptions` (type), `MarkSerializerSpec` (type), `MarkdownItPlugin` (type), `MarkdownRule` (type), `NodeSerializer` (type) |
| `@editor-components/math` | `math`, `MathEditMode` (type), `MathEditing` (type), `MathExit` (type), `MathOptions` (type), `MathSelect` (type), `OpenMathOptions` (type) |
| `@editor-components/math/react` | `editor as MathEditor`, `math` |
| `@editor-components/media` | `file`, `image`, `mediaBlock`, `mediaUpload`, `uploadPresence`, `video`, `FileAttrs` (type), `ImageAttrs` (type), `MediaAlign` (type), `MediaAttrs` (type), `MediaBlockAttrs` (type), `MediaBlockAttrsOf` (type), `MediaBlockSpec` (type), `MediaFigureAttrs` (type), `MediaFileOptions` (type), `MediaMeasureOptions` (type), `MediaPicker` (type), `MediaResizeSide` (type), `MediaSize` (type), `MediaUploadOptions` (type), `MediaUploadProgress` (type), `MediaUploader` (type), `MediaWidth` (type), `SetMediaAttrs` (type), `SetMediaAttrsOptions` (type), `SetMediaLinkOptions` (type), `UploadPresence` (type), `UploadPresenceEntry` (type), `UploadPresenceStatus` (type), `VideoAttrs` (type) |
| `@editor-components/media/react` | `FileView`, `ImageView`, `parts as MediaBlock`, `VideoView`, `file`, `image`, `useMediaBlock`, `useMediaToolbar`, `video`, `BlockFile` (type), `MediaBlockOptions` (type), `MediaKind` (type), `MediaStatus` (type), `MediaViewsOptions` (type), `UseMediaBlock` (type), `UseMediaToolbar` (type) |
| `@editor-components/mentions` | `mentions`, `LinkMetadata` (type), `LinkResolver` (type), `MentionAttrs` (type), `MentionKind` (type), `MentionSpecOptions` (type), `MentionsOptions` (type), `PageResolver` (type), `ResolvedMentionAttrs` (type) |
| `@editor-components/mentions/dates` | `dateMentions`, `DateChange` (type), `DateFormat` (type), `DateFormatOptions` (type), `DateMentionsOptions` (type), `DatePicker` (type), `DateSuggestion` (type), `DateValue` (type), `InsertDateMentionOptions` (type), `ResolvedDateValue` (type), `Weekday` (type) |
| `@editor-components/mentions/dates/format` | `dateLabel`, `dateSuggestions`, `dayAndTime`, `firstDayOfWeek`, `formatDateRange`, `formatLongDate`, `fromISODate`, `toISODate`, `DateFormatOptions` (type), `DateSuggestion` (type), `Weekday` (type) |
| `@editor-components/mentions/react` | `DateMentionView`, `MentionView`, `dateMentions`, `mentions`, `MentionViewProps` (type) |
| `@editor-components/mermaid` | `mermaid`, `renderMermaid`, `CodePreview` (type), `DiagramImageOptions` (type), `MermaidApi` (type), `MermaidResult` (type), `RenderMermaidOptions` (type) |
| `@editor-components/mermaid/react` | `MermaidPreview`, `useMermaidDiagram`, `MermaidPreviewProps` (type), `UseMermaidDiagram` (type) |
| `@editor-components/message` | `copyOf`, `Copied` (type), `CopyOptions` (type) |
| `@editor-components/message/react` | `message as Message`, `useMessage`, `UseMessage` (type) |
| `@editor-components/page` | `pageAttrs`, `pageAttrsOf`, `pageTitle`, `pageTitleOf`, `PageAttrs` (type), `PageFont` (type), `PageTitleOptions` (type) |
| `@editor-components/page/react` | `parts as PageHeader`, `isImageIcon`, `usePageHeader`, `UsePageHeader` (type) |
| `@editor-components/react` | `index_parts as Editor`, `PortalContainerProvider`, `ariaKeyShortcuts`, `elementAnchor`, `fieldKeyDown`, `isComposingKey`, `joinProps`, `keepFocus`, `lineAnchor`, `ownedView`, `preventEditorHandler`, `rangeAnchor`, `rectOf`, `useCommand`, `useCommandState`, `useEditorState`, `useEditorView`, `useEffectListener`, `useExtension`, `useFocusChange`, `useKeymap`, `useMenuItems`, `useNodeView`, `usePhrase`, `usePopup`, `viewComponentsOf`, `withStyle`, `CloseOptions` (type), `CommandButtonProps` (type), `CommandState` (type), `DocRange` (type), `FieldKeyEvent` (type), `MenuItemWithState` (type), `NodeProps` (type), `NodeView` (type), `PartDataAttributes` (type), `PartProps` (type), `PartState` (type), `Phrase` (type), `PortalContainerProviderProps` (type), `PreventableEvent` (type), `RenderProp` (type), `UseCommandOptions` (type), `UseExtensionOptions` (type), `UseKeymapOptions` (type), `UsePopup` (type), `ViewComponents` (type), `VirtualAnchor` (type) |
| `@editor-components/react/utils` | `defaultAction`, `mergePartProps`, `preventable`, `skipsEditorHandler`, `slotAttribute`, `stateAttributes`, `useCopy`, `useEditorDispatch`, `usePart`, `usePortalContainer`, `useTextDirection`, `UseCopy` (type), `UseCopyOptions` (type), `UsePartParameters` (type) |
| `@editor-components/react/tokens` | `editorTokens`, `isEditorToken`, `tokenGroups`, `EditorToken` (type), `TokenGroup` (type), `TokenName` (type), `TokenSpec` (type) |
| `@editor-components/react/tokens.stylex` | `tokens` |
| `@editor-components/review` | `review`, `suggestions`, `BlocksReplacedReason` (type), `Change` (type), `ReplacedBlocks` (type), `SuggestionsOptions` (type) |
| `@editor-components/review/react` | `changeAnchor` |
| `@editor-components/table` | `table`, `InsertTableOptions` (type), `TableAxis` (type), `TableCellTag` (type), `TableLine` (type), `TableOptions` (type), `TableResize` (type), `TableResizePreview` (type) |
| `@editor-components/table/react` | `controls as TableControls`, `TableRowView`, `TableView`, `table`, `useTableControls`, `TableDragProps` (type), `TableLineCommand` (type), `TableLineItem` (type), `TableMenu` (type), `TableMenuChange` (type), `UseTableControls` (type) |
| `@editor-components/table-of-contents` | `tableOfContents`, `HeadingEntry` (type), `ScrollToHeadingOptions` (type), `TableOfContentsAttrs` (type) |
| `@editor-components/table-of-contents/react` | `TableOfContentsView`, `tableOfContents`, `useActiveHeading`, `useTableOfContents`, `TableOfContentsViewProps` (type), `TableOfContentsViewsOptions` (type), `UseActiveHeadingOptions` (type), `UseTableOfContents` (type), `UseTableOfContentsOptions` (type) |
| `@editor-components/toolbar` | `bubbleMenu`, `bubbleMenuOf`, `bubbleMenuShows`, `textSelected`, `BubbleMenuShowsOptions` (type), `BubbleMenuState` (type) |
| `@editor-components/toolbar/react` | `toolbar as Toolbar`, `useBubbleMenu`, `useToolbar`, `BubbleAnchors` (type), `BubblePlacement` (type), `BubblePlacementOptions` (type), `BubblePosition` (type), `ToolbarOrientation` (type), `UseBubbleMenu` (type), `UseBubbleMenuOptions` (type), `UseToolbar` (type), `UseToolbarOptions` (type) |

<!-- /frozen-surface -->

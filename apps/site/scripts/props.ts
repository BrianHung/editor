// Writes src/docs/props.ts, the docs' props and options tables, from the TypeScript types the registry
// and the packages export: each member's name, its type as written, its default (`@default`, or a
// closing "Default …." sentence) and its doc comment. A member without a doc comment fails the run.
// For each set of headless parts (PARTS) it also writes, per part, its props, its state, the `data-*`
// attributes and CSS variables its `…DataAttributes` and `…CssVars` list, and the list of parts. A
// part that renders an attribute or sets a variable its list doesn't name fails the run.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { DOC_FOR_ITEM } from "../src/docs/items.ts";
import { phraseRows } from "./phrases.ts";
import { cssVariables, tokenTables } from "./tokens.ts";

/**
 * Each table: the module, and the type it documents, written with `$` for the module (`$.PageOptions`,
 * or `Props<typeof $.FindBar>` for a component's inline props); `rest` names whose element props it
 * passes on, `omit` what another table documents, and `returned` marks what a hook returns (every member is there).
 */
type Spec = { from: string; type: string; omit?: string[]; rest?: string; returned?: boolean };

const TABLES: Record<string, Spec> = {
  pageEditorProps: { from: "@/components/page-editor", type: "$.PageEditorProps" },
  pageEditorRootProps: { from: "@/components/page-editor", type: "$.PageEditorRootProps" },
  pageEditorControlsProps: { from: "@/components/page-editor", type: "$.PageEditorControlsProps" },
  definePageOptions: { from: "@/components/page-editor", type: "$.PageOptions" },
  messageComposerProps: { from: "@/components/message-composer", type: "$.MessageComposerProps", rest: "`Composer.Root`'s" },
  messageOptions: { from: "@/components/message-composer", type: "$.MessageOptions" },
  commentComposerProps: { from: "@/components/comment-composer", type: "$.CommentComposerProps", rest: "`MessageComposer`'s" },
  messageProps: { from: "@/components/message", type: "$.MessageProps", rest: "`Message.Root`'s" },
  messageRootProps: { from: "@editor-components/message/react", type: "$.Message.RootProps", rest: "a `div`'s" },
  slashMenuProps: { from: "@/components/ui/slash-menu", type: "Props<typeof $.SlashMenu>" },
  blockType: { from: "@editor-components/extensions/block-types", type: "$.BlockType" },
  mentionMenuProps: { from: "@/components/ui/mention-menu", type: "$.MentionMenuProps" },
  mentionSection: { from: "@/components/ui/mention-menu", type: "$.MentionSection" },
  mentionable: { from: "@/components/ui/mention-menu", type: "$.Mentionable" },
  formattingToolbarProps: { from: "@/components/ui/formatting-toolbar", type: "Props<typeof $.FormattingToolbar>" },
  bubbleToolbarProps: { from: "@/components/ui/formatting-toolbar", type: "$.BubbleToolbarProps" },
  blockHandleProps: { from: "@/components/ui/block-handle", type: "$.BlockHandleProps" },
  linkPopoverProps: { from: "@/components/ui/link-popover", type: "$.LinkPopoverProps" },
  linkPreviewProps: { from: "@/components/ui/link-preview", type: "$.LinkPreviewProps" },
  pagePreviewProps: { from: "@/components/ui/page-preview", type: "$.PagePreviewProps" },
  findBarProps: { from: "@/components/ui/find-bar", type: "Props<typeof $.FindBar>" },
  codeLanguageMenuProps: { from: "@/components/ui/code-language-menu", type: "Props<typeof $.CodeLanguageMenu>" },
  pageHeaderProps: { from: "@/components/ui/page-header", type: "$.PageHeaderProps" },
  pageOutlineProps: { from: "@/components/ui/page-outline", type: "$.PageOutlineProps" },
  embedProviderFields: { from: "@editor-components/embed", type: "$.EmbedProvider" },
  imageOptions: { from: "@editor-components/media", type: "Props<typeof $.image>" },
  videoOptions: { from: "@editor-components/media", type: "Props<typeof $.video>" },
  fileOptions: { from: "@editor-components/media", type: "Props<typeof $.file>" },
  emojiPickerButtonProps: { from: "@/components/ui/emoji-picker", type: "$.EmojiPickerButtonProps", rest: "`EmojiPicker`'s" },
  aiChatProps: { from: "@/components/ai-chat", type: "$.AiChatProps" },
  aiEditProps: { from: "@/components/ai-edit", type: "$.AiEditProps" },
  mockChatTransportOptions: { from: "@/components/mock-chat-transport", type: "$.MockChatTransportOptions" },
  useMessageResult: { from: "@editor-components/message/react", type: "$.UseMessage", returned: true },
  characterCountOptions: { from: "@editor-components/character-count", type: "$.CharacterCountOptions" },
  useCharacterCountResult: { from: "@editor-components/character-count", type: "$.CharacterCountState", returned: true },
  // The registry items' own pages
  autocompleteMenuProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuProps" },
  autocompleteMenuRootProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuRootProps" },
  autocompleteMenuContentProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuContentProps" },
  autocompleteMenuPopupProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuPopupProps", rest: "a `div`'s" },
  autocompleteMenuListProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuListProps", rest: "`Autocomplete.List`'s" },
  autocompleteMenuPendingProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuPendingProps", rest: "a `div`'s" },
  autocompleteMenuCloseItemProps: { from: "@/components/ui/autocomplete-menu", type: "$.AutocompleteMenuCloseItemProps", rest: "`AutocompleteMenu.Item`'s" },
  menuCompletion: { from: "@/components/ui/autocomplete-row", type: "$.MenuCompletion" },
  completion: { from: "@editor-components/autocomplete", type: "$.Completion" },
  completionResult: { from: "@editor-components/autocomplete", type: "$.CompletionResult" },
  blockMenuItemsProps: { from: "@/components/ui/block-menu", type: "$.BlockMenuItemsProps" },
  blockActionsButtonProps: { from: "@/components/ui/block-menu", type: "Props<typeof $.BlockActionsButton>" },
  lastEdited: { from: "@/components/ui/block-menu-sections", type: "$.LastEdited" },
  blockChoicesOptions: { from: "@/components/ui/block-types", type: "$.BlockChoicesOptions" },
  blockChoice: { from: "@/components/ui/block-types", type: "$.BlockChoice" },
  colorMenuProps: { from: "@/components/ui/color-menu", type: "$.ColorMenuProps" },
  colorItemsProps: { from: "@/components/ui/color-menu", type: "$.ColorItemsProps" },
  paletteStyleProps: { from: "@/components/ui/color-palette", type: "Props<typeof $.PaletteStyle>" },
  datePickerProps: { from: "@/components/ui/date-picker", type: "Props<typeof $.DatePicker>" },
  diagramActionsProps: { from: "@/components/ui/diagram-viewer", type: "$.DiagramActionsProps" },
  diagramViewerProps: { from: "@/components/ui/diagram-viewer", type: "$.DiagramViewerProps" },
  editorMenuContentProps: { from: "@/components/ui/editor-menu", type: "$.EditorMenuContentProps", rest: "Base UI's `Menu.Popup`'s" },
  editorMenuItemProps: { from: "@/components/ui/editor-menu", type: "$.EditorMenuItemProps", rest: "Base UI's `Menu.Item`'s" },
  editorTooltipProps: { from: "@/components/ui/editor-tooltip", type: "$.EditorTooltipProps" },
  mediaToolbarProps: { from: "@/components/ui/media-controls", type: "$.MediaToolbarProps" },
  mediaPickerProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaPicker>" },
  mediaPickerTab: { from: "@/components/ui/media-controls", type: "$.MediaPickerTab" },
  mediaLinkFormProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaLinkForm>" },
  mediaUploadButtonProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaUploadButton>" },
  pasteMenuProps: { from: "@/components/ui/paste-menu", type: "Props<typeof $.PasteMenu>" },
  // Every other exported part of the registry items: its own props, then its root's.
  editorMenuProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenu>", rest: "its root's" },
  editorMenuCheckboxItemProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuCheckboxItem>", rest: "its root's" },
  editorMenuGroupProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuGroup>", rest: "its root's" },
  editorMenuLabelProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuLabel>", rest: "its root's" },
  editorMenuRadioGroupProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuRadioGroup>", rest: "its root's" },
  editorMenuRadioItemProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuRadioItem>", rest: "its root's" },
  editorMenuSeparatorProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuSeparator>", rest: "its root's" },
  editorMenuShortcutProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuShortcut>", rest: "its root's" },
  editorMenuTriggerProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorMenuTrigger>", rest: "its root's" },
  editorSubmenuProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorSubmenu>", rest: "its root's" },
  editorSubmenuTriggerProps: { from: "@/components/ui/editor-menu", type: "Props<typeof $.EditorSubmenuTrigger>", rest: "its root's" },
  menuLabelProps: { from: "@/components/ui/autocomplete-row", type: "Props<typeof $.MenuLabel>", rest: "its root's" },
  matchProps: { from: "@/components/ui/autocomplete-row", type: "Props<typeof $.Match>", rest: "its root's" },
  enterHintProps: { from: "@/components/ui/autocomplete-row", type: "Props<typeof $.EnterHint>", rest: "its root's" },
  menuBadgeProps: { from: "@/components/ui/autocomplete-row", type: "Props<typeof $.MenuBadge>", rest: "its root's" },
  menuRowProps: { from: "@/components/ui/autocomplete-row", type: "Props<typeof $.MenuRow>", rest: "its root's" },
  menuSkeletonProps: { from: "@/components/ui/autocomplete-row", type: "Props<typeof $.MenuSkeleton>", rest: "its root's" },
  menuPlacementProps: { from: "@/components/ui/autocomplete-menu", type: "Props<typeof $.MenuPlacement>", rest: "its root's" },
  autocompleteMenuCollectionProps: { from: "@/components/ui/autocomplete-menu", type: "Props<typeof $.AutocompleteMenu.Collection>", rest: "its root's" },
  autocompleteMenuItemProps: { from: "@/components/ui/autocomplete-menu", type: "Props<typeof $.AutocompleteMenu.Item>", rest: "its root's" },
  autocompleteMenuEmptyProps: { from: "@/components/ui/autocomplete-menu", type: "Props<typeof $.AutocompleteMenu.Empty>", rest: "its root's" },
  autocompleteMenuFooterProps: { from: "@/components/ui/autocomplete-menu", type: "Props<typeof $.AutocompleteMenu.Footer>", rest: "its root's" },
  autocompleteMenuPreviewProps: { from: "@/components/ui/autocomplete-menu", type: "Props<typeof $.AutocompleteMenu.Preview>", rest: "its root's" },
  blockRowProps: { from: "@/components/ui/slash-menu", type: "Props<typeof $.BlockRow>", rest: "its root's" },
  mentionRowProps: { from: "@/components/ui/mention-menu", type: "Props<typeof $.MentionRow>", rest: "its root's" },
  emojiMenuRowProps: { from: "@/components/ui/emoji-menu", type: "Props<typeof $.EmojiMenuRow>", rest: "its root's" },
  emojiMenuCellProps: { from: "@/components/ui/emoji-menu", type: "Props<typeof $.EmojiMenuCell>", rest: "its root's" },
  emojiPickerPanelProps: { from: "@/components/ui/emoji-picker", type: "Props<typeof $.EmojiPickerPanel>", rest: "its root's" },
  colorSwatchProps: { from: "@/components/ui/color-menu", type: "Props<typeof $.ColorSwatch>", rest: "its root's" },
  blockHandleRootProps: { from: "@/components/ui/block-handle", type: "Props<typeof $.BlockHandle.Root>", rest: "its root's" },
  blockHandlePositionerProps: { from: "@/components/ui/block-handle", type: "Props<typeof $.BlockHandle.Positioner>", rest: "its root's" },
  blockHandleAddProps: { from: "@/components/ui/block-handle", type: "Props<typeof $.BlockHandle.Add>", rest: "its root's" },
  blockHandleMenuProps: { from: "@/components/ui/block-handle", type: "Props<typeof $.BlockHandle.Menu>", rest: "its root's" },
  blockHandleDragProps: { from: "@/components/ui/block-handle", type: "Props<typeof $.BlockHandle.Drag>", rest: "its root's" },
  blockHandleMenuContentProps: { from: "@/components/ui/block-handle", type: "Props<typeof $.BlockHandle.MenuContent>", rest: "its root's" },
  menuSearchProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.MenuSearch>", rest: "its root's" },
  blockMenuFooterProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.BlockMenuFooter>", rest: "its root's" },
  codeBlockItemsProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.CodeBlockItems>", rest: "its root's" },
  moveToSubmenuProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.MoveToSubmenu>", rest: "its root's" },
  turnIntoSubmenuProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.TurnIntoSubmenu>", rest: "its root's" },
  colorSubmenuProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.ColorSubmenu>", rest: "its root's" },
  blockActionItemsProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.BlockActionItems>", rest: "its root's" },
  reviewItemsProps: { from: "@/components/ui/block-menu-sections", type: "Props<typeof $.ReviewItems>", rest: "its root's" },
  blockMenuContentProps: { from: "@/components/ui/block-menu", type: "Props<typeof $.BlockMenuContent>", rest: "its root's" },
  toolbarSeparatorProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.ToolbarSeparator>", rest: "its root's" },
  markButtonsProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.MarkButtons>", rest: "its root's" },
  blockTypeButtonProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.BlockTypeButton>", rest: "its root's" },
  listButtonsProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.ListButtons>", rest: "its root's" },
  linkButtonProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.LinkButton>", rest: "its root's" },
  quoteButtonProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.QuoteButton>", rest: "its root's" },
  codeBlockButtonProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.CodeBlockButton>", rest: "its root's" },
  highlightButtonProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.HighlightButton>", rest: "its root's" },
  clearFormattingButtonProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.ClearFormattingButton>", rest: "its root's" },
  equationButtonProps: { from: "@/components/ui/toolbar-buttons", type: "Props<typeof $.EquationButton>", rest: "its root's" },
  blockMenuProps: { from: "@/components/ui/toolbar-menus", type: "Props<typeof $.BlockMenu>", rest: "its root's" },
  toolbarMenuProps: { from: "@/components/ui/toolbar-menus", type: "Props<typeof $.ToolbarMenu>", rest: "its root's" },
  markItemProps: { from: "@/components/ui/toolbar-menus", type: "Props<typeof $.MarkItem>", rest: "its root's" },
  blockItemProps: { from: "@/components/ui/toolbar-menus", type: "Props<typeof $.BlockItem>", rest: "its root's" },
  editorCalendarProps: { from: "@/components/ui/editor-calendar", type: "Props<typeof $.EditorCalendar>", rest: "its root's" },
  editorCalendarDayButtonProps: { from: "@/components/ui/editor-calendar", type: "Props<typeof $.EditorCalendarDayButton>", rest: "its root's" },
  mediaToolbarButtonProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaToolbarButton>", rest: "its root's" },
  mediaAlignMenuProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaAlignMenu>", rest: "its root's" },
  mediaCaptionButtonProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaCaptionButton>", rest: "its root's" },
  mediaViewOriginalProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaViewOriginal>", rest: "its root's" },
  mediaReplaceButtonProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaReplaceButton>", rest: "its root's" },
  mediaDeleteButtonProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaDeleteButton>", rest: "its root's" },
  mediaPickerTabsProps: { from: "@/components/ui/media-controls", type: "Props<typeof $.MediaPickerTabs>", rest: "its root's" },
  imagePickerProps: { from: "@/components/ui/image-controls", type: "Props<typeof $.ImagePicker>", rest: "its root's" },
  imageToolbarProps: { from: "@/components/ui/image-controls", type: "Props<typeof $.ImageToolbar>", rest: "its root's" },
  imageControlsProps: { from: "@/components/ui/image-controls", type: "Props<typeof $.ImageControls>", rest: "its root's" },
  videoPickerProps: { from: "@/components/ui/video-controls", type: "Props<typeof $.VideoPicker>", rest: "its root's" },
  videoToolbarProps: { from: "@/components/ui/video-controls", type: "Props<typeof $.VideoToolbar>", rest: "its root's" },
  videoControlsProps: { from: "@/components/ui/video-controls", type: "Props<typeof $.VideoControls>", rest: "its root's" },
  fileBlockProps: { from: "@/components/ui/file-block", type: "Props<typeof $.FileBlock>", rest: "its root's" },
  filePickerProps: { from: "@/components/ui/file-block", type: "Props<typeof $.FilePicker>", rest: "its root's" },
  embedPickerProps: { from: "@/components/ui/embed-controls", type: "Props<typeof $.EmbedPicker>", rest: "its root's" },
  embedToolbarProps: { from: "@/components/ui/embed-controls", type: "Props<typeof $.EmbedToolbar>", rest: "its root's" },
  codeHeaderLanguageProps: { from: "@/components/ui/code-language-menu", type: "Props<typeof $.CodeHeaderLanguage>", rest: "its root's" },
  codeHeaderCopyProps: { from: "@/components/ui/code-language-menu", type: "Props<typeof $.CodeHeaderCopy>", rest: "its root's" },
  codeHeaderWrapProps: { from: "@/components/ui/code-language-menu", type: "Props<typeof $.CodeHeaderWrap>", rest: "its root's" },
  codeHeaderProps: { from: "@/components/ui/code-language-menu", type: "Props<typeof $.CodeHeader>", rest: "its root's" },
  // The recipes' main components.
  slackComposerProps: { from: "@/components/slack-composer", type: "$.SlackComposerProps", rest: "a `div`'s" },
  chatGPTComposerProps: { from: "@/components/chatgpt-composer", type: "$.ChatGPTComposerProps", rest: "a `div`'s" },
  claudeComposerProps: { from: "@/components/claude-composer", type: "$.ClaudeComposerProps", rest: "a `div`'s" },
  tableControlsProps: { from: "@/components/ui/table-controls", type: "Props<typeof $.TableControls>", rest: "its root's" },
  toolbarLinkFieldProps: { from: "@/components/ui/link-popover", type: "Props<typeof $.ToolbarLinkField>", rest: "its root's" },
  coverPickerProps: { from: "@/components/ui/page-header", type: "Props<typeof $.CoverPicker>", rest: "its root's" },
  iconPickerProps: { from: "@/components/ui/page-header", type: "Props<typeof $.IconPicker>", rest: "its root's" },
  pageAppearanceItemsProps: { from: "@/components/ui/page-header", type: "Props<typeof $.PageAppearanceItems>", rest: "its root's" },
  pageSettingsMenuProps: { from: "@/components/ui/page-header", type: "Props<typeof $.PageSettingsMenu>", rest: "its root's" },
  pageEditorContentProps: { from: "@/components/page-editor", type: "Props<typeof $.PageEditor.Content>", rest: "its root's" },
  messageComposerContentProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Content>", rest: "its root's" },
  messageComposerHeaderProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Header>", rest: "its root's" },
  messageComposerFooterProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Footer>", rest: "its root's" },
  messageComposerStartProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Start>", rest: "its root's" },
  messageComposerEndProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.End>", rest: "its root's" },
  messageComposerAttachProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Attach>", rest: "its root's" },
  messageComposerSendProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Send>", rest: "its root's" },
  messageComposerStopProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Stop>", rest: "its root's" },
  messageComposerCancelProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Cancel>", rest: "its root's" },
  messageComposerExpandProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Expand>", rest: "its root's" },
  messageComposerAttachmentsProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Attachments>", rest: "its root's" },
  messageComposerAttachmentProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.Attachment>", rest: "its root's" },
  messageComposerPastedAttachmentProps: { from: "@/components/message-composer", type: "Props<typeof $.MessageComposer.PastedAttachment>", rest: "its root's" },
  commentPopoverProps: { from: "@/components/comment-composer", type: "Props<typeof $.CommentPopover>", rest: "its root's" },
  messageContentProps: { from: "@/components/message", type: "Props<typeof $.Message.Content>", rest: "its root's" },
  copyToComposerProps: { from: "@/components/ai-chat", type: "Props<typeof $.CopyToComposer>", rest: "its root's" },
  streamdownReplyProps: { from: "@/components/streamdown-reply", type: "Props<typeof $.StreamdownReply>", rest: "its root's" },
  aiEditTriggerProps: { from: "@/components/ai-edit", type: "Props<typeof $.AiEdit.Trigger>", rest: "its root's" },
  columnControlsProps: { from: "@/components/ui/column-controls", type: "Props<typeof $.ColumnControls>", rest: "its root's" },
  tableOfContentsProps: { from: "@/components/ui/table-of-contents", type: "Props<typeof $.TableOfContents>", rest: "its root's" },
  // (end of the registry items)
  // The headless parts
  useAutocompleteResult: { from: "@editor-components/autocomplete/react", type: "$.UseAutocomplete", returned: true },
  useBubbleMenuResult: { from: "@editor-components/toolbar/react", type: "$.UseBubbleMenu", returned: true },
  useComposerResult: { from: "@editor-components/composer/react", type: "$.UseComposer", returned: true },
  useFindResult: { from: "@editor-components/find/react", type: "$.UseFind", returned: true },
  useLinkPopoverResult: { from: "@editor-components/link-popover/react", type: "$.UseLinkPopover", returned: true },
  useBlockHandleResult: { from: "@editor-components/block-handle/react", type: "$.UseBlockHandle", returned: true },
  useTableControlsResult: { from: "@editor-components/table/react", type: "$.UseTableControls", returned: true },
  useMathEditorResult: { from: "@editor-components/math/react", type: "$.UseMathEditor", returned: true },
  useMediaBlockResult: { from: "@editor-components/media/react", type: "$.UseMediaBlock", returned: true },
  // (end of the headless parts)
};

/** Headless parts: a namespace a package exports (`Toolbar` from `@editor-components/toolbar/react`), by table prefix. */
const PARTS: Record<string, { from: string; namespace: string }> = {
  editor: { from: "@editor-components/react", namespace: "Editor" },
  autocomplete: { from: "@editor-components/autocomplete/react", namespace: "Autocomplete" },
  toolbar: { from: "@editor-components/toolbar/react", namespace: "Toolbar" },
  composer: { from: "@editor-components/composer/react", namespace: "Composer" },
  message: { from: "@editor-components/message/react", namespace: "Message" },
  find: { from: "@editor-components/find/react", namespace: "Find" },
  linkPopover: { from: "@editor-components/link-popover/react", namespace: "LinkPopover" },
  blockHandle: { from: "@editor-components/block-handle/react", namespace: "BlockHandle" },
  tableControls: { from: "@editor-components/table/react", namespace: "TableControls" },
  mathEditor: { from: "@editor-components/math/react", namespace: "MathEditor" },
  mediaBlock: { from: "@editor-components/media/react", namespace: "MediaBlock" },
  codeBlock: { from: "@editor-components/code-block/react", namespace: "CodeBlock" },
  pageHeader: { from: "@editor-components/page/react", namespace: "PageHeader" },
};

const site = fileURLToPath(new URL("..", import.meta.url));

export type PropRow = { name: string; type: string; default?: string; description?: string };

/** JSDoc tags a description may carry; any other `@word` that starts a line is the text's own. */
const TAGS = new Set(["default", "deprecated", "example", "param", "returns", "see", "since", "throws", "internal", "remarks", "type"]);

/**
 * A symbol's doc comment as one line. TypeScript reads a line that starts with `@` as a tag, which cuts
 * the text at "… from" + a new line starting `@editor-components/…`; those are put back.
 */
function docOf(symbol: ts.Symbol, checker: ts.TypeChecker): string {
  let text = ts.displayPartsToString(symbol.getDocumentationComment(checker));
  for (const tag of symbol.getJsDocTags(checker)) {
    if (TAGS.has(tag.name)) continue;
    text += ` @${tag.name}${tag.text ? ` ${ts.displayPartsToString(tag.text)}` : ""}`;
  }
  return text
    .replace(/\s+/g, " ")
    .replace(/@(\S+) \//g, "@$1/")
    .trim();
}

/** The tables, read from the types. */
export function propsTables(tables: Record<string, Spec> = TABLES): Record<string, PropRow[] | string[][]> {
  const config = ts.getParsedCommandLineOfConfigFile(join(site, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  if (!config) throw new Error("apps/site/tsconfig.json doesn't parse");
  const entry = join(site, "src/docs/__props.ts");
  const specs = Object.entries(tables);
  const code = [
    "type Props<F extends (...args: never[]) => unknown> = NonNullable<Parameters<F>[0]>;",
    ...specs.map(([, spec], i) => `import type * as M${i} from "${spec.from}";\nexport type T${i} = ${spec.type.replaceAll("$", `M${i}`)};`),
    ...Object.values(PARTS).map(({ from, namespace }, i) => `import type { ${namespace} as P${i} } from "${from}";\nexport type N${i} = typeof P${i};`),
  ].join("\n");
  const host = ts.createCompilerHost(config.options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (f) => f === entry || fileExists(f);
  host.readFile = (f) => (f === entry ? code : readFile(f));
  host.getSourceFile = (f, language, ...rest) => (f === entry ? ts.createSourceFile(f, code, language, true) : getSourceFile(f, language, ...rest));
  const program = ts.createProgram([entry], { ...config.options, noEmit: true, incremental: false }, host);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry);
  if (!source) throw new Error("props: the entry isn't in the program");
  const errors = ts.getPreEmitDiagnostics(program, source).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  if (errors.length) throw new Error(`props: ${errors.join("\n")}`);

  const problems: string[] = [];
  const out: Record<string, PropRow[] | string[][]> = {};
  const rowsOf = (type: ts.Type, spec: Spec) => {
    const rows: PropRow[] = [];
    let inherited = false;
    for (const prop of checker.getPropertiesOfType(type)) {
      const declaration = prop.declarations?.[0];
      // What React's element props bring is the element's to document, not ours.
      if (!declaration || declaration.getSourceFile().fileName.includes("/node_modules/")) {
        // Base UI's `render`, which every part takes, is ours to point at.
        if (prop.name === "render" && declaration?.getSourceFile().fileName.includes("@base-ui/react"))
          rows.push({
            name: "render",
            type: "ReactElement | ((props, state) => ReactElement)",
            description: "What to draw in the part's place, as Base UI's `render`.",
          });
        else inherited = true;
        continue;
      }
      if (spec.omit?.includes(prop.name)) continue;
      const written = ts.isPropertySignature(declaration) || ts.isPropertyDeclaration(declaration) ? declaration.type : undefined;
      const typeText = (written?.getText() ?? checker.typeToString(checker.getTypeOfSymbolAtLocation(prop, declaration))).replace(/\s+/g, " ");
      let description = docOf(prop, checker);
      const tag = prop.getJsDocTags(checker).find((t) => t.name === "default");
      let value = tag?.text ? ts.displayPartsToString(tag.text).trim() : undefined;
      const said = /(?:^|\s)Default:? ((?:`[^`]*`|[^.`])+)\.$/.exec(description);
      if (said?.[1] && !value) {
        value = said[1].trim();
        description = description.slice(0, said.index).trim();
      }
      if (!description && prop.name === "className") description = "Classes for its root element.";
      if (!description) problems.push(`${spec.from} ${spec.type}.${prop.name}`);
      const optional = (prop.flags & ts.SymbolFlags.Optional) !== 0;
      rows.push({
        name: prop.name,
        type: typeText,
        ...(value ? { default: value.startsWith("`") || /\s/.test(value) ? value : `\`${value}\`` } : {}),
        description: optional || spec.returned ? description : `Required. ${description}`,
      });
    }
    if (inherited && spec.rest) rows.push({ name: "…", type: "", description: `The rest of ${spec.rest} props.` });
    return rows;
  };
  /** The generated alias `name`, which the entry above declares for each table and namespace. */
  const alias = (name: string) => {
    const decl = source.statements.find((s): s is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(s) && s.name.text === name);
    if (!decl) throw new Error(`${entry}: no type ${name}`);
    return decl.name;
  };
  specs.forEach(([table, spec], i) => {
    out[table] = rowsOf(checker.getTypeAtLocation(alias(`T${i}`)), spec);
  });

  const resolved = (symbol: ts.Symbol) => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
  const ours = (node: ts.Node | undefined) => !!node && !node.getSourceFile().fileName.includes("/node_modules/");
  /** A type as a table shows it: its members, without `undefined`; a flag, on or off, is `—`. */
  const shown = (type: ts.Type) => {
    const members = (type.isUnion() ? type.types : [type]).filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    const flag = (t: ts.Type) => !!(t.flags & ts.TypeFlags.BooleanLiteral) || (t.isStringLiteral() && t.value === "");
    return members.every(flag) ? "—" : members.map((t) => checker.typeToString(t)).join(" | ");
  };
  /** What a part's state is: the argument its `className` function takes, if it has members of its own. */
  const stateOf = (props: ts.Type) => {
    const className = props.getProperty("className");
    const given = className && checker.getTypeOfSymbol(className);
    const call = given && (given.isUnion() ? given.types : [given]).flatMap((t) => t.getCallSignatures())[0];
    const state = call?.getParameters()[0];
    return state && checker.getTypeOfSymbol(state);
  };
  /** The entries of a part's `…DataAttributes` or `…CssVars`: each key, the name it holds, and its doc comment and tags. */
  const entriesOf = (list: ts.Symbol | undefined) =>
    list
      ? checker.getPropertiesOfType(checker.getTypeOfSymbol(list)).map((entry) => {
          const declaration = entry.declarations?.[0];
          const value = checker.getTypeOfSymbol(entry);
          const tag = (name: string) => entry.getJsDocTags(checker).find((t) => t.name === name);
          const type = declaration && ts.getJSDocTags(declaration).find(ts.isJSDocTypeTag);
          return {
            key: entry.name,
            name: value.isStringLiteral() ? value.value : "",
            description: docOf(entry, checker),
            type: type?.typeExpression.type.getText(),
            default: tag("default")?.text && ts.displayPartsToString(tag("default")?.text),
          };
        })
      : [];
  /**
   * The `data-*` attributes a part's code writes, with the type of what it writes, and the CSS
   * variables it sets: in its props and on the element it returns, in its `state` (Base UI's
   * `useRender` writes each key as `data-<key>`), then in a component of ours it returns
   * (`return <Button …/>`), and last on the elements inside, so a `data-slot` is the part's own.
   */
  const writtenBy = (declaration: ts.Node) => {
    const own = new Map<string, string>();
    const inner = new Map<string, string>();
    const variables = new Set<string>();
    const seen = new Set<ts.Node>();
    const inState = (node: ts.Node) => {
      let literal = node.parent;
      if (ts.isSatisfiesExpression(literal.parent)) literal = literal.parent;
      return ts.isObjectLiteralExpression(node.parent) && ts.isPropertyAssignment(literal.parent) && literal.parent.name.getText() === "state";
    };
    const returned = (node: ts.Node): boolean => ts.isReturnStatement(node.parent) || (ts.isParenthesizedExpression(node.parent) && returned(node.parent));
    const element = (attr: ts.JsxAttribute) => (ts.isJsxOpeningElement(attr.parent.parent) ? attr.parent.parent.parent : attr.parent.parent);
    const visit = (node: ts.Node): void => {
      if (ts.isTypeNode(node)) return;
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text.startsWith("--")) variables.add(node.text);
      const attr = ts.isJsxAttribute(node)
        ? node.name.getText()
        : (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && inState(node)
          ? `data-${node.name.getText().replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`
          : ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)
            ? node.name.text
            : "";
      const found = ts.isJsxAttribute(node) && !returned(element(node)) ? inner : own;
      if (attr.startsWith("data-") && !found.has(attr)) {
        const init =
          ts.isJsxAttribute(node) || ts.isPropertyAssignment(node) ? node.initializer : ts.isShorthandPropertyAssignment(node) ? node.name : undefined;
        const value = init && ts.isJsxExpression(init) ? init.expression : init;
        found.set(attr, !value ? "—" : ts.isStringLiteral(value) ? JSON.stringify(value.text) : shown(checker.getTypeAtLocation(value)));
      }
      ts.forEachChild(node, visit);
      if ((ts.isJsxSelfClosingElement(node) || ts.isJsxElement(node)) && returned(node)) {
        const tag = ts.isJsxElement(node) ? node.openingElement.tagName : node.tagName;
        const symbol = checker.getSymbolAtLocation(tag);
        const component = symbol && resolved(symbol).valueDeclaration;
        if (component && ours(component) && !seen.has(component)) {
          seen.add(component);
          visit(component);
        }
      }
    };
    visit(declaration);
    for (const [attr, type] of inner) if (!own.has(attr)) own.set(attr, type);
    return { data: own, variables };
  };

  const unlisted: string[] = [];
  Object.entries(PARTS).forEach(([key, { from, namespace }], i) => {
    const parts: string[][] = [];
    const members = checker.getPropertiesOfType(checker.getTypeAtLocation(alias(`N${i}`)));
    const member = (name: string) => members.find((m) => m.name === name);
    const query = alias(`N${i}`).parent;
    const imported = ts.isTypeAliasDeclaration(query) && ts.isTypeQueryNode(query.type) ? checker.getSymbolAtLocation(query.type.exprName) : undefined;
    const exported = imported ? checker.getExportsOfModule(resolved(imported)) : [];
    for (const part of members) {
      if (!/^[A-Z]/.test(part.name)) continue;
      // A part the namespace re-exports (`export { Attachment } from "./attachments"`) has its docs and code where it is declared.
      const own = resolved(part);
      const declaration = own.valueDeclaration ?? own.declarations?.[0];
      if (!declaration) continue;
      const type = checker.getTypeOfSymbolAtLocation(own, declaration);
      const props = type.getCallSignatures()[0]?.getParameters()[0];
      if (!props) continue;
      const name = `${namespace}.${part.name}`;
      const about = docOf(own, checker);
      if (!about) problems.push(`${from} ${name}`);
      parts.push([`\`${name}\``, about]);
      const propsType = checker.getTypeOfSymbolAtLocation(props, declaration);
      out[`${key}${part.name}Props`] = rowsOf(propsType, { from, type: name, rest: "its element's" });

      // Its `…State`, or what its `className` is given: `Toolbar.Mark`'s is `Toolbar.ButtonState`.
      const named = exported.find((e) => e.name === `${part.name}State`);
      const state = named ? checker.getDeclaredTypeOfSymbol(resolved(named)) : stateOf(propsType);
      if (state?.getProperties().some((p) => ours(p.declarations?.[0])))
        out[`${key}${part.name}State`] = rowsOf(state, { from, type: `${name}State`, returned: true });
      const written = writtenBy(declaration);
      // `data-slot` first, as it names the part.
      const attributes = entriesOf(member(`${part.name}DataAttributes`)).sort((a, b) => Number(b.name === "data-slot") - Number(a.name === "data-slot"));
      const variables = entriesOf(member(`${part.name}CssVars`));
      for (const attr of written.data.keys())
        if (!attributes.some((e) => e.name === attr)) unlisted.push(`${from} ${name} writes ${attr}: list it in ${namespace}.${part.name}DataAttributes`);
      for (const variable of written.variables)
        if (!variables.some((e) => e.name === variable)) unlisted.push(`${from} ${name} sets ${variable}: list it in ${namespace}.${part.name}CssVars`);
      for (const e of [...attributes, ...variables]) if (!e.description) problems.push(`${from} ${namespace}.${part.name} ${e.name}`);
      out[`${key}${part.name}Data`] = attributes.map((e) => {
        const inState = state?.getProperty(e.key);
        const type = e.type ?? (inState ? shown(checker.getTypeOfSymbol(inState)) : (written.data.get(e.name) ?? "—"));
        return [`\`${e.name}\``, type, e.description];
      });
      out[`${key}${part.name}CssVars`] = variables.map((e) => [`\`${e.name}\``, e.default ? `\`${e.default}\`` : "—", e.description]);
    }
    out[`${key}Parts`] = parts.sort(([a], [b]) => Number(b?.endsWith(".Root`")) - Number(a?.endsWith(".Root`")));
  });
  if (unlisted.length) throw new Error(`These parts write what their lists don't name:\n  ${unlisted.join("\n  ")}`);
  if (problems.length) throw new Error(`These members have no doc comment, which their docs table needs:\n  ${problems.join("\n  ")}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tables = propsTables();
  const body = Object.entries(tables)
    .map(
      ([name, rows]) =>
        `export const ${name}: ${Array.isArray(rows[0]) || /(Data|CssVars|Parts)$/.test(name) ? "string[][]" : "PropRow[]"} = ${JSON.stringify(rows, null, 2)};`,
    )
    .join("\n\n");
  const tokens = `/** The design tokens by group, from the token table (scripts/tokens.ts). */\nexport const tokenTables: Record<string, string[][]> = ${JSON.stringify(tokenTables(), null, 2)};

/** The CSS variables each page's parts read, by page and part (scripts/tokens.ts). */
export const cssVariables: Record<string, Record<string, string[][]>> = ${JSON.stringify(cssVariables(DOC_FOR_ITEM), null, 2)};

/** Every phrase the packages and components translate, and where each is from (scripts/phrases.ts). */
export const phraseRows: string[][] = ${JSON.stringify(phraseRows(), null, 2)};`;
  writeFileSync(
    join(site, "src/docs/props.ts"),
    `// Written by scripts/props.ts from the types' doc comments; change those, not this file.\nimport type { PropRow } from "@brianhung/docs-ui";\n\n${body}\n\n${tokens}\n`,
  );
  console.log(`src/docs/props.ts: ${Object.keys(tables).length} tables`);
}

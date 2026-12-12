// The docs' tables, shared by the page and its Markdown (scripts/assets.ts).

import type { PropRow } from "@brianhung/docs-ui";

export const shortcuts: string[][] = [
  ["Heading", "`#`–`######` then space"],
  ["Lists", "`-`, `1.` then space; Tab and Shift+Tab nest"],
  ["To-do", "`[]` then space; ⌘Enter toggles"],
  ["Toggle list", "`>` then space; ⌘Enter folds"],
  ["Toggle heading", "`>` then space at the start of a heading; ⌘Enter folds"],
  ["Quote", '`"` then space; `>` with `defineBasicExtension({ quoteTrigger: ">" })`, which leaves toggle lists to the `/` menu'],
  ["Code block", "` ``` `; Tab indents selected lines"],
  ["Divider", "`---`"],
  ["Bold, italic, underline, strike, code", "⌘B, ⌘I, ⌘U, ⌘⇧S, ⌘E; `**`, `*` or `_`, `~~` or `~`, `` ` ``"],
  [
    "Link",
    "⌘K edits; a URL pasted over a selection links it; a web address typed and followed by a space becomes a link; only http, https, mailto, tel and relative links are kept",
  ],
  ["Arrows and signs", "`->`, `<-`, `>=`, `<=`, `!=` and `--` become →, ←, ≥, ≤, ≠ and — (`defineTypography`)"],
  ["Pasted Markdown", "Read by each package's Markdown rules (`defineMarkdownPaste` from `@editor-components/markdown`)"],
];

export const math: string[][] = [
  ["`$x^2$` or `$$x^2$$`, closed in a line", "Inline equation"],
  ["`$$` and a space, or Enter, on an empty line", "Block equation, open for editing"],
  ["Backspace right after either", "The text back, as typed"],
  ["⌘⌥E", "The selected text as an inline equation (`makeInlineMath`, which `makeInlineMath.bind(keys)` moves). Not with `{ inline: false }`"],
  ["Click, Enter on a selected equation, or an arrow key onto an inline one", "Opens it, the cursor at the end it came in from"],
];

export const entryPoints: string[][] = [
  [
    "`@editor-components/react`",
    "`Editor.Root`, `Editor.Content`, `useEditorState`, `useEditorView`, `useCommand`, `useCommandEffect`, `useExtension`, `useEffectListener`, `defineNodeComponents`, `defineMarkComponents`, `useNodeProps`, `rangeAnchor`, `lineAnchor`, `elementAnchor`, `useCopy`, `shallowEqual`",
  ],
  ["`@editor-components/toolbar`", "`defineBubbleMenu`, `bubbleMenuOf`, `focusToolbar`, `toolbarFocusRequested`"],
  ["`@editor-components/toolbar/react`", "`Toolbar.*`, `useBubbleMenu`"],
  ["`@editor-components/link-popover`", "`defineLinkPopover`, `openLinkEditor`, `closeLinkEditor`, `isLinkEditorOpen`, `previewTargetAt`"],
  ["`@editor-components/link-popover/react`", "`LinkPopover.*`, `useLinkPopover`, `useLinkPreview`"],
  [
    "`@editor-components/block-handle`",
    "`defineBlockHandle`, `blockHandleOf`, `blockHoverOf`, `openBlockMenu`, `closeBlockMenu`, `hideBlockHandle(view)`, `dragBlock`",
  ],
  ["`@editor-components/block-handle/react`", "`useBlockHandle`"],
  ["`@editor-components/block-selection/react`", "`useSelectedBlocks`"],
  ["`@editor-components/mermaid/react`", "`MermaidPreview`, `useMermaidDiagram`"],
  ["`@editor-components/autocomplete/react`", "`Autocomplete.*`, `useAutocomplete`"],
  ["`@editor-components/react/tokens.css`", "Design tokens (`--editor-*`), light and dark"],
  [
    "`@editor-components/react/base.css`",
    "The text: paragraphs, headings, lists, quotes, code, dividers, links, tables (prosemirror-tables' nodes) and the selection, at zero specificity",
  ],
  ["`@editor-components/react/content.css`", "`base.css` and every package's `styles.css` in one file"],
  ["`@editor-components/<package>/styles.css`", "What that package draws, in its own layer (see Styling)"],
  ["`@editor-components/react/theme.css`", "Tailwind v4 utilities for the tokens"],
  ["`@editor-components/react/shadcn.css`", "The tokens from a shadcn/ui theme"],
];

export const extensionParts: [string, string][] = [
  ["defineNodes, defineMarks", "Node and mark specs, merged into one schema."],
  ["defineNodeAttr", "An attribute added to nodes another extension defines."],
  ["definePlugin", "A ProseMirror plugin or a list of them, or a function of the editor's context that returns them."],
  ["defineKeymap", "Key bindings; higher priorities run first."],
  ["defineInputRule", "Input rules, such as Markdown shortcuts."],
  ["defineNodeViews({ name: view })", "Node views, keyed by node type, as ProseMirror's `nodeViews` prop takes them."],
];

export const extensionPoints: [string, string][] = [
  [
    "defineFacet<Input, Output>({ combine, enables })",
    "An extension point of your own: `facet.of(value)` adds to it. Its value is known per configuration, so a plugin being made reads it with `ctx.facet(facet)`.",
  ],
  ["facetValue(state, facet)", "A facet's inputs, combined, in a state."],
  [
    "defineCommand({ name, keys, fallback })",
    "A ProseMirror `Command` whose handlers extensions add with `command.handler(fn)`; they run by priority. `command.keyHandler(fn)` runs only from its keys, never from a button that runs the command.",
  ],
  ["enter, deleteBackward, deleteForward, indent, outdent", "Enter, Backspace, Delete, Tab and Shift+Tab, as named commands."],
  [
    "transactionListeners",
    "Listeners told of each dispatch a view applies, once, after it is drawn: `transactionListeners.of(({ transactions, startState, state, view }) => …)`. A state the view was given unrecorded is one update with `gap: true`.",
  ],
  [
    "ViewPlugin, pluginViewOf(view, plugin)",
    "A plugin's view that commands, listeners and hooks reach, as CodeMirror's `ViewPlugin` and `view.plugin(p)`: `new Plugin({ view: plugin.view })`. One instance per editor, kept through a reconfigure, destroyed a microtask after the editor lets the plugin go; null once its editor is destroyed.",
  ],
  ["onEffect(effect, fn)", "A listener for one kind of effect: an event, which no state keeps."],
  [
    "facets.dispatchFilters",
    "What a view dispatches in place of a transaction: the transaction, another, or `null` to drop it. `filterDispatch(state, tr)` runs them.",
  ],
  [
    "dispatchTransaction",
    "A plain view's `dispatchTransaction`: `new EditorView(place, { state, dispatchTransaction })` runs the dispatch filters and records what the view applies for its listeners. `logTransactions(view, startState, applied)`, from `@editor-components/core/binding`, records it in a view whose state you keep.",
  ],
  [
    "defineEffect<T>({ map, set })",
    "A kind of effect; `map` moves one that holds a position through later changes, as CodeMirror's `StateEffect.define({ map })`. `set: true` declares one whose each effect sets the whole value, the only kind `effectOf` reads.",
  ],
];

export const helpers: [string, string][] = [
  ["union(...extensions)", "One extension from several."],
  ["withPriority(extension, Priority.high)", "Orders an extension's keys and plugins before or after others."],
  [
    "resolve(extension, { schema?, state? })",
    "ProseMirror's `{ schema, plugins }`; given a `schema`, checked against it; given a `state`, the plugins its configuration made, for `state.reconfigure`.",
  ],
  ["createState(extension, { content })", "An `EditorState`, from HTML or JSON content."],
  ["isActive(state, type, attrs?)", "Whether a mark or node type, or its name, is active at the selection."],
  ["sequence(...commands)", "Several commands as one transaction. Asked without `dispatch`, it asks each of the state as it is."],
  ["setContent, getHTML, getText, parseContent", "Reading and writing the document."],
  ["isDOMElement(value), isDOMNode(value)", "Whether a value is a DOM element or node, by `nodeType`, so one from an iframe counts."],
  ["isRemoteTransaction(tr)", "Whether a transaction brings in a collaborator's edit, so a plugin that writes in `appendTransaction` can skip it."],
];

export const parts: [string, string][] = [
  ["Editor.Root", "Holds the state. `extension` and `defaultContent` are read on mount; `onDocChange` reports each new document."],
  ["Editor.Content", "The editable text. Takes `className` and ARIA props, such as `aria-label`."],
  [
    "useLinkPopover()",
    "The link at the cursor: `open`, `mode` (view or edit, from ⌘K), the href, and submit, remove and close, for a popover of your own. Needs `defineLinkPopover()`.",
  ],
  [
    "useLinkPreview()",
    "When to show a card for the link or mention the pointer rests on, or the selected mention: `open`, `target`, `pending` (to start loading), `anchor` and `popupProps`.",
  ],
  [
    "Toolbar.Root, .Group, .Button, .Mark, .Block, .Separator",
    "React Aria's toolbar: the arrows move between buttons and Tab leaves. A pressed button has `aria-pressed` and `data-active`; one whose command doesn't apply is `aria-disabled`, and still reachable.",
  ],
  [
    "useBubbleMenu()",
    "Whether a toolbar over the selected text should show, and its `anchor` (or `endAnchor`, where the selection ends), for a popover of your own. Needs `defineBubbleMenu()`. Alt+F10 in the text moves focus into it; Escape there returns it.",
  ],
];

export const hooks: [string, string][] = [
  ["useEditorState(select, equal?)", "A value derived from the state; re-renders only when it changes."],
  ["useEditorView()", "ProseMirror's `EditorView`, or null before it mounts."],
  ["useCommand()", "Runs a command on the view and returns focus to the text."],
  [
    "useCommandEffect(make, deps)",
    "Runs a command as `useEffect` runs a function: made as `useMemo` makes a value, run after React commits and again when `deps` change, without taking focus. State that follows a prop: `useCommandEffect(() => setPeople(people), [people])`.",
  ],
  ["useMode()", 'The editor\'s mode: `"edit"`, `"suggest"`, `"comment"` or `"view"`.'],
  ["useEditable()", 'Whether the person can change the document (in `"edit"` or `"suggest"`).'],
  ["useExtension(extension)", "Adds plugins and keys while the component is mounted."],
  ["defineNodeComponents({ name: Component })", "Draws node types with React components."],
  ["defineMarkComponents({ name: Component })", "Draws mark types with React components."],
  ["useNodeProps()", "Inside a component that `defineNodeComponents` draws: its node, `getPos` and decorations."],
];

export const registry: [string, string][] = [
  ["page-editor", "A page: the text, a `/` menu, a toolbar over the selection, a handle beside each block, tables, equations, code and find."],
  ["page-header", "A page's cover, icon, and Add icon and Add cover above its title, and the typeface, Small text and Full width for a page menu."],
  [
    "message-composer",
    "A message box from parts: the text, send and controls of your own anywhere inside. Enter sends, or any key you bind, with `@`, `/` and `:` menus, a tray of files, an edit mode and a pending send.",
  ],
  ["comment-composer", "A comment box from the message composer's parts, for an issue or a page: ⌘Enter or Enter sends, Cancel and Save while editing."],
  ["slash-menu", "The `/` menu of blocks. Offers only the blocks the editor's schema has."],
  [
    "mention-menu",
    "The `@` menu of people, pages, issues, channels or any kind of your own, under their headings. Picking one inserts a mention of it, or writes `@Label` in an editor without `defineMentions()`.",
  ],
  ["emoji-menu", "The `:` menu of emoji, matched by shortcode and keyword."],
  ["emoji-picker", "An emoji picker in a popover, opened from a button; it inserts at the selection."],
  [
    "formatting-toolbar",
    "Mark buttons as a row, or a toolbar over the selection (`BubbleToolbar`): turn into, marks, color, link, quote, code block, lists, your actions. Alt+F10 moves into it, Escape back.",
  ],
  ["block-handle", "The + and ⋮⋮ beside the block under the pointer: drag to move it, or open its menu."],
  ["link-popover", "The link at the cursor: open, copy, edit or remove it. ⌘K edits."],
  ["link-preview", "A card under the link or mention the pointer rests on, or the selected mention, holding what you choose."],
  ["page-preview", "A linked page drawn small and read-only, for a hover card."],
  ["table-controls", "Grips on the hovered table's rows and columns, each with a menu, and + bars to add a line."],
  ["math-editor", "A popover for an equation's TeX, previewed in place as you type."],
  ["media-controls", "What image, video and embed controls share: a corner toolbar, and a picker with tabs, a link field and an upload button."],
  ["image-controls", "An image's toolbar (alignment, size, caption, alt text, the original, replace, delete) and the picker of an empty image block."],
  ["video-controls", "A video's toolbar and the picker of an empty video block: Upload, or a link to a file or a video site."],
  ["file-block", "A file's row (icon, name, size) with a menu (Download, View original, Rename, Replace, Delete), and the picker of an empty file block."],
  ["embed-controls", "A link picker for an embed, its toolbar, and the Paste as menu for a pasted link."],
  ["embed-providers", "Every embed provider recipe in one list, for `defineEmbed({ providers })`; or `embed-provider-<site>` for one site."],
  ["column-controls", "The handle between two columns, to share the row between them."],
  ["code-language-menu", "A code block's header, with Copy and Wrap as icon buttons, and a combobox for its language under its language button."],
  ["diagram-viewer", "Expand and Download for a diagram's code block: the diagram over the page, zoomed by a click or the bar near the bottom."],
  ["find-bar", "Find and replace in a popover at the editor's top right."],
  ["table-of-contents", "The table of contents block: a link to each heading, indented by its level, that scrolls to it."],
  ["page-outline", "A line for each heading at the page's right edge; pointing or tabbing opens the list of headings."],
  ["color-menu", "A palette's text colors and backgrounds, for a toolbar or a menu of your own."],
  ["color-palette", "Nine named colors for text and backgrounds, light and dark, and `PaletteStyle`, which writes them as CSS variables."],
  ["editor-menu", "A menu in the editor's look: items with an icon, description and shortcut, radio items, submenus."],
  ["autocomplete-menu", "A completion list in a popover under the text it completes; the `/`, `@` and `:` menus are built on it."],
  ["editor-tooltip", "A hint over an editor button, with its keys."],
  ["editor-icons", "Every icon the components draw, by name. The one file to edit to use another icon set."],
];

export const tokens: string[][] = [
  ["`--editor-font`, `--editor-font-size`, `--editor-line-height`", "The text"],
  ["`--editor-foreground`, `--editor-muted`, `--editor-accent`, `--editor-link`", "Colors of the text"],
  ["`--editor-h1-size`, `--editor-heading-weight`, `--editor-block-gap`", "Headings and spacing between blocks"],
  ["`--editor-code-background`, `--editor-code-foreground`", "Inline code and code blocks"],
  [
    "`--editor-menu-*`",
    "Menus: background, border, radius, shadow, highlight, width, icon size, and whether items show descriptions, shortcuts and separators",
  ],
  ["`--editor-toolbar-*`", "Toolbar buttons: size, radius, hover and active colors"],
  ["`--editor-composer-*`", "The message box: background, border, radius, padding"],
  ["`--editor-send-*`", "The send button, enabled and disabled"],
  ["`--editor-mention-background`, `--editor-mention-foreground`, `--editor-mention-radius`, `--editor-mention-padding`", "Mentions in the text"],
  ["`--editor-avatar-*`, `--editor-mention-weight`", "People in the mention menu"],
];

// Component pages: each registry component's props

export const pageEditorProps: PropRow[] = [
  {
    name: "defaultContent",
    type: "Content",
    description:
      "The first document, as HTML or ProseMirror JSON. Read on mount. HTML is parsed in the browser, so a server renders the editor empty; pass JSON to render the content on the server.",
  },
  { name: "extension", type: "Extension", default: "`definePage()`", description: "Your own extensions. Read on mount." },
  { name: "onDocChange", type: "(doc: Node) => void", description: "Called with each new document." },
  {
    name: "mode",
    type: '"edit" | "suggest" | "comment" | "view"',
    default: '`"edit"`',
    description: "What the person may do; read-only modes hide the handle, the menus and the formatting. See [Modes](/docs/modes/).",
  },
  { name: "label", type: "string", default: '`"Page text"`', description: "The text's accessible name." },
  {
    name: "onComment",
    type: "(view: EditorView) => void",
    description:
      "Comment on the selection, as Notion's toolbar and block menu do: anchor a thread to it (`addComment`) and open your composer. Shows Comment in the toolbar and in each block's menu, where the block's text is selected first.",
  },
  { name: "palette", type: "Palette", default: "`palette` from color-palette", description: "The colors the toolbar's and the block menu's Color offer." },
  {
    name: "mentions",
    type: "MentionSection[]",
    description: "The people and pages the default `@` menu offers after the days (@today, @next friday), each listed or searched for.",
  },
  {
    name: "mediaBreakout",
    type: "boolean",
    default: "`true`",
    description: "Whether an image's align menu offers Wide and Full width, past the text column (its `layout`).",
  },
  { name: "linkSuggestions", type: "LinkSuggestion[]", description: "Pages offered under the link field (⌘K), as Recents." },
  { name: "className", type: "string", description: "Classes for the text." },
  { name: "children", type: "ReactNode", description: "More parts inside the editor, such as an `EmojiPickerButton` or a page outline." },
];

export const pageEditorParts: string[][] = [
  [
    "`PageEditor.Root`",
    "The page's editor, `definePage()`'s by default, with `defaultContent`, `onDocChange` and `mode`. It renders only its children, in order: a header or a title of your own, then `PageEditor.Content`, then the menus.",
  ],
  ["`PageEditor.Content`", 'The text, named "Page text" unless given `aria-label`, with find\'s matches highlighted.'],
  [
    "`PageEditor.Controls`",
    "What the page's own blocks open: the link popover (`linkSuggestions`), the equation editor, the date picker, the image, video and embed toolbars (`mediaBreakout`), a pasted link's choices, the file picker, and the column, code language, table and find controls.",
  ],
  [
    "The menus",
    "Registry items of their own, placed as children: `SlashMenu`, `MentionMenu`, `BlockHandle`, `EmojiMenu` and `BubbleToolbar`, or menus of yours in their place.",
  ],
];

export const definePageOptions: PropRow[] = [
  { name: "placeholder", type: "string", default: "`\"Write, or type '/' for commands…\"`", description: "Shown in an empty paragraph." },
  {
    name: "triggers",
    type: "Record<string, string>",
    default: '`{ "/": "slash", "@": "mention", ":": "emoji" }`',
    description: "The menus typing opens, by character.",
  },
  { name: "mentions", type: "MentionsOptions", description: "Options for `defineMentions`." },
  { name: "images", type: "MediaFileOptions", description: "Options for `defineImage`: `upload`, for pasted, dropped and chosen files." },
  { name: "videos", type: "MediaFileOptions", description: "Options for `defineVideo`, as `images` for `defineImage`." },
  {
    name: "embeds",
    type: "EmbedOptions",
    description: "Options for `defineEmbed`: `providers`, the sites whose links embed (none when unset), and `fetchBookmark`.",
  },
  { name: "title", type: "string", description: "A title as the page's first node, with this placeholder. None when unset." },
];

export const messageComposerProps: PropRow[] = [
  {
    name: "onSend",
    type: "(message: { text: string; doc: Node; attachments: SentAttachment[] }) => unknown",
    description:
      "Called with the text, line breaks as `\\n`, the document and the files in the tray, each uploaded, with its `src`, `file` and `preview`; the box then empties. Return a promise to keep the send pending (`data-pending`, send disabled) until it settles; if it rejects, the text and its files come back.",
  },
  {
    name: "placeholder",
    type: "string",
    description:
      "Shown while the box is empty, and the text's accessible name. `defineComposer({ placeholderDecoration: false })` keeps only the name, for a box that draws its own.",
  },
  { name: "editing", type: "boolean", description: "Edit mode: Send is named Save, `Cancel` shows, and Escape cancels. Send keeps the text." },
  { name: "onCancel", type: "() => void", description: "Called on Cancel or Escape while editing." },
  {
    name: "onEditLast",
    type: "() => void",
    description: "Open your last message to edit: ↑ in an empty box, with `editLastOnArrowUp()` in the editor's extension.",
  },
  {
    name: "onRefused",
    type: "(reason: string) => void",
    description:
      "Called with the reason when a send is refused by a `refuseSend` rule: the key, Send or `send()` pressed with a message the rule holds back. Never on a dry run.",
  },
  {
    name: "upload",
    type: "MediaUpload",
    description:
      "Uploads each file put in the tray (`defineComposer({ attachments: true })`): report `onProgress`, stop when `signal` aborts, resolve with `{ src }`. Send waits until every file is in. Without it, files are ready as they go in, for `onSend` to upload.",
  },
  {
    name: "onFiles",
    type: "(files: File[]) => void",
    description: "Files pasted or dropped on the text, for an app that keeps files itself. Unset, they go to the tray, or to the editor.",
  },
  {
    name: "menuAnchor",
    type: '"caret" | "box" | Element | VirtualAnchor',
    default: '`"caret"`',
    description: "What the `@`, `/` and `:` menus open against: each at its query, the whole box at its edge, or an element or anchor of yours.",
  },
  { name: "menuSide", type: '"top" | "bottom"', default: '`"top"`', description: "Which side the menus open on." },
  { name: "emoji", type: "boolean", default: "`true`", description: "The built-in `:` emoji menu." },
  { name: "children", type: "ReactNode", description: "The parts, controls of your own and menus, in any arrangement." },
];

export const composerParts: string[][] = [
  [
    "`MessageComposer`",
    "The box, a part inside an editor whose extension has `defineComposer()`: `Editor.Root`, or `Editor.Provider` for a view you own. Every part and control of yours goes inside it.",
  ],
  [
    "`MessageComposer.Content`",
    'The text. Takes `aria-label`, named by the placeholder otherwise; `unstyled`, which leaves the library\'s stylesheets off it; and `autoFocus`, read once as it mounts: `true` or `"end"` puts the caret after the text, as an edit goes on, `"start"` before it, and while the text can\'t take focus yet (a popover opening) it tries again each frame for half a second.',
  ],
  ["`MessageComposer.Header`", "A row above the text, such as a formatting toolbar."],
  ["`MessageComposer.Footer`", "The row under the text."],
  ["`MessageComposer.Start`, `.End`", "The footer's two ends: actions, and send."],
  [
    "`MessageComposer.Send`",
    "Sends, by running `sendMessage` as the key does, so its handlers (a length limit) apply. Named Send, or Save while editing; disabled while empty, pending, uploading or disabled, and enabled with `data-refused` while a `refuseSend` rule holds the message back, so pressing it calls `onRefused`. `idle` is shown in its place while the box is empty, such as a voice button.",
  ],
  ["`MessageComposer.Cancel`", "Shown only while editing; cancels."],
  ["`MessageComposer.Attachments`", "The tray, drawn while it has files. Its children are a function of each file; a `MessageComposer.Attachment` by default."],
  ["`MessageComposer.Attachment`", "One file: an image's thumbnail or a file's card, its upload bar, Retry when it failed, and Remove."],
];

export const composerAttrs: string[][] = [
  ["`data-empty`", "No text and no files."],
  [
    "`data-multiline`",
    "A line break, a second block, or text that has wrapped. It stays until the box is empty, so a layout doesn't flip back and forth as a line is edited.",
  ],
  ["`data-focused`", "The text has focus."],
  ["`data-disabled`", "The editor isn't editable (`mode` other than `edit`)."],
  ["`data-editing`", "`editing` is set."],
  ["`data-pending`", "`onSend`'s promise hasn't settled. Also on `Send`."],
  ["`data-refused`", "A `refuseSend` rule holds the message back. Also on `Send`."],
  ["`data-attachments`", "How many files are in the tray."],
  ["`data-menu-anchor`", "`caret`, `box` or `element`: what the menus open against."],
];

export const useComposerFields: string[][] = [
  ["`isEmpty`, `isMultiline`, `isFocused`, `isDisabled`, `isEditing`, `isPending`", "The state the root's `data-*` attributes show."],
  ["`canSend`", "Something to send, every file uploaded, nothing pending, not disabled, and no `refuseSend` rule holding it back."],
  ["`refusal`", "A `refuseSend` rule's reason the message can't go, or null: for a hint by the box."],
  [
    "`menuAnchor`",
    "What a menu opens against: an element or anchor, or null for the caret. Give it to the positioner: `anchor={menuAnchor ?? useAutocomplete().anchor}`.",
  ],
  ["`attachments`", "The files in the tray, each with its `status`: `uploading`, `failed` or `done`."],
  ["`addFiles(files)`", "Puts files in the tray, from a picker of yours; they start uploading."],
  ["`removeAttachment(id)`, `retry(id)`", "Takes a file out, stopping its upload; uploads a failed one again."],
  ["`send()`", "Runs `sendMessage`, as the key and Send do (a refused message calls `onRefused`); returns whether the message went."],
  ["`cancel()`", "Cancels an edit."],
  ["`clear()`", "Empties the box."],
  ["`focus()`", "Puts the caret in the text."],
  ["`setContent(content)`", "Replaces the text, such as with a draft."],
];

export const attachmentHooks: string[][] = [
  [
    "`useAttachment()`",
    "Inside a `MessageComposer.Attachment`: its name, size and image preview, and `remove()` and `retry()`, for a part of your own. Outside React, `attachmentFilesOf(view)` gives each file and preview by id (null without a composer).",
  ],
];

export const composerCommands: string[][] = [
  [
    "`openCompletionWith(trigger)`",
    "From `@editor-components/autocomplete`: types a trigger (`/`, `@`, `:`) and opens the menu its sources answer, as typing it would. `openCompletion` opens the editor's first trigger.",
  ],
  [
    "`sendMessage`",
    "The named command every send runs: the key, `MessageComposer.Send` and `useComposer().send()`. A rule that holds a message back is `refuseSend(rule)`; what a key means besides sending, `sendMessage.keyHandler(fn)`.",
  ],
  [
    "`refuseSend(rule)`",
    "Holds a message back: `rule(state)` gives the reason it can't go, or null. It only answers, so it can be asked any number of times; `onRefused` hears a refused send. `sendRefusalOf(state)` reads the reason.",
  ],
  [
    "`canSend(state)`",
    "Whether the box would send now: something to send, nothing pending, and no `refuseSend` rule holding it back. `sendMessage` is the one command that sends.",
  ],
  [
    "`connectComposer(view, handlers)`",
    "Gives a view `onSend`, `onRefused`, `onCancel`, `onEditLast`, `onFiles` and `upload`, without React; returns the disconnect.",
  ],
  ["`configureComposer({ editing, placeholder })`", "Sets the edit mode and the placeholder, without React."],
  ["`addAttachments(files)`, `removeAttachment(id)`, `retryAttachment(id)`", "The tray, without React."],
];

export const composerNamedCommands: string[][] = [
  ["`sendMessage`", "Sends the message. With nothing to send, the key still does nothing else. Never while an IME composes."],
  ["`newLine`", "What Enter is in a page: the next list item, a line in code, else a new paragraph."],
  ["`cancelEdit`", "Leaves an edit without saving (`onCancel`). Only while editing; otherwise the key goes on."],
  ["`editLastMessage`", "Opens your last message to edit (`onEditLast`). Only in an empty box; otherwise ↑ moves the caret."],
  ["`focusAttachments`", "From the start of the text, ← or ↑ goes into the tray of files. Only with files in it."],
];

export const keyBehaviours: string[][] = [
  ["`sendOnEnter()`", "Enter sends, and ⌘Enter too. The default."],
  ["`sendOnModEnter()`", "⌘Enter sends; Enter is the text's."],
  ["`newLineOnShiftEnter()`", "Shift+Enter starts a line. The default."],
  ["`newLineOnEnter()`", "Enter starts a line, and Shift+Enter too. Pair it with `sendOnModEnter()`."],
  ["`cancelOnEscape()`", "Escape leaves an edit. The default."],
  ["`editLastOnArrowUp()`", "↑ in an empty box edits your last message; with text, it moves the caret."],
  ["`continueListOnSend()`", "In a list, the send and new-line keys start the next item, and on an empty item leave the list."],
];

export const featureCommands: string[][] = [
  ["`editLink`", "`@editor-components/link-popover`", "⌘K: the link field for the link at the cursor or the selected text"],
  ["`showBlockMenu`", "`@editor-components/block-handle`", "⌘/: the menu of the block with the cursor"],
  ["`makeInlineMath`", "`@editor-components/math`", "⌘⌥E: the selected text as an inline equation"],
  ["`toggleHighlight`", "`@editor-components/extensions/color`", "⌘⇧H: a background, `defineColor`'s `highlight`"],
  ["`focusToolbar`", "`@editor-components/toolbar`", "Alt+F10: into the toolbar over the selection"],
];

export const keymapRecipes: string[][] = [
  ["ChatGPT, Claude", "The defaults", '`defineMessage({ blocks: ["list", "code"] })`'],
  ["Slack", "`continueListOnSend()`, `editLastOnArrowUp()`", "`defineMessage()`"],
  ["A Linear comment", "`sendOnModEnter()`, `newLineOnEnter()`", "`defineMessage()`"],
  ["A Notion comment", "The defaults", "`defineMessage({ blocks: [] })`"],
];

export const keyPriorities: string[][] = [
  ["`highest`", "An open menu's keys: `@`, `/` and `:`'s Enter, arrows and Escape."],
  ["`high`", "The box's commands: `sendMessage`, `newLine`, `cancelEdit`, `editLastMessage`."],
  ["`default`", "An extension's own keys, and `useKeymap` unless given a priority."],
  ["`low`", "A named command's keys by default, such as the page's `enter`, under anything bound to the same key."],
];

export const commentComposerProps: PropRow[] = [
  {
    name: "extension",
    type: "Extension",
    default: "`union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage())`",
    description:
      "The editor's extension: the box (`defineComposer()`), its keys and its schema. By default ⌘Enter sends and Enter starts a line; `union(defineComposer(), defineMessage())` sends on Enter. Read on mount.",
  },
  { name: "menuSide", type: '"top" | "bottom"', default: '`"bottom"`', description: "A comment box sits in a page, so menus open under the line." },
  { name: "actions", type: "ReactNode", description: "Before Cancel and send, such as an attach button." },
  { name: "attached", type: "ReactNode", description: "Above the text, such as the files attached." },
  { name: "defaultContent", type: "Content", description: "The text to start with, such as the comment being edited. Read on mount." },
  {
    name: "autoFocus",
    type: 'boolean | "start" | "end"',
    description: "Focuses the text as it mounts (`MessageComposer.Content`'s): the caret at the end, as an edit goes on, or at the start. Read on mount.",
  },
  { name: "…", type: "MessageComposerProps", description: "Everything `MessageComposer` takes: `editing`, `onCancel`, `onRefused`." },
];

export const messageProps: PropRow[] = [
  {
    name: "variant",
    type: '"plain" | "bubble"',
    default: '`"plain"`',
    description:
      "`plain`: text on the page, a reply or a channel's message. `bubble`: at the end of its row in a bubble, your own message in a conversation, by the `--editor-message-bubble-*` tokens.",
  },
  {
    name: "children",
    type: "ReactNode",
    default: "`<Message.Content />`",
    description: "What the message holds: its text, and a name, a time or actions around it.",
  },
  { name: "…", type: "Message.Root's props", description: "`extension`, `content`, `markdown` and `streaming`, below, and a `div`'s." },
];

export const messageRootProps: PropRow[] = [
  {
    name: "extension",
    type: "Extension",
    description:
      "What the message is drawn with: the composer's nodes and marks, the node views to draw, and for `markdown` each package's Markdown rules (`defineMessageView()`). Read on mount; messages given the same value share one schema, so make it once, outside the component.",
  },
  {
    name: "content",
    type: "Node | object",
    description:
      "The message as a document, such as the composer's `onSend` gives, or its JSON. A document of another schema with the same nodes is read into the message's.",
  },
  { name: "markdown", type: "string", description: "The message as Markdown. While streaming, the whole text so far, with more on the end each time." },
  {
    name: "streaming",
    type: "boolean",
    default: "`false`",
    description:
      "More of `markdown` is coming: only the block being written is read again, it reads as it will once finished, a caret follows the text, and the root has `data-streaming`. Set it false when the text is complete.",
  },
];

export const useMessageResult: PropRow[] = [
  { name: "doc", type: "Node", description: "The document drawn: as given, or as the Markdown so far reads." },
  { name: "streaming", type: "boolean", description: "Whether more is coming." },
];

export const slashMenuProps: PropRow[] = [
  {
    name: "filter",
    type: "(type: BlockType) => boolean",
    description: "Which of the editor's block types to offer; every one by default. Keep it the same between renders.",
  },
  {
    name: "empty",
    type: "ReactNode",
    default: '`"No results"`',
    description: "Shown when nothing matches; Enter then closes the menu and keeps the text, as do two more characters, as in Notion.",
  },
  { name: "className", type: "string", description: "Classes for the menu." },
];

export const blockType: PropRow[] = [
  {
    name: "id",
    type: "string",
    description: 'The kind, the same whichever extension makes it (`"heading-1"`, `"bulleted-list"`). Labels, icons and a menu\'s order key on it.',
  },
  { name: "title", type: "string", description: "Its name in English, and what typing matches first. `BlockTypeLabels` says it in other words." },
  { name: "description", type: "string", description: "A line under the label." },
  { name: "group", type: "string", description: "Its kind, for the menu's sections: `text`, `list`, `block`, `media`, `math`, `inline` or `layout`." },
  { name: "keywords", type: "readonly string[]", description: "Other words it is found by." },
  { name: "icon", type: "string", description: "The icon's name in your set (`heading1`); `block-types` draws it from `editor-icons`." },
  {
    name: "markdown",
    type: "string",
    description: "The Markdown that makes it as you type, such as `##` or `[]`, shown at the row's end as Notion shows it (`--editor-menu-markdown-display`).",
  },
  { name: "keys", type: "string", description: "The keys that do the same, as ProseMirror writes them, such as `Mod-Alt-1`." },
  { name: "node", type: "string", description: "The node it makes." },
  { name: "insert", type: "Command", description: "What `/` runs; without it, `turnInto`." },
  {
    name: "turnInto",
    type: "Command",
    description: "What Turn into runs, from any block (`turnInto` from `@editor-components/extensions/block-types`); without it, Turn into doesn't offer it.",
  },
  { name: "isActive", type: "(state) => boolean", description: "Whether the selection is in one." },
];

export const mentionMenuProps: PropRow[] = [
  { name: "sections", type: "MentionSection[]", description: "Sections in order, each with its heading and its things, or a search for them." },
  { name: "entities", type: "Mentionable[]", description: "Things of any kind, grouped by kind under each kind's heading." },
  { name: "people", type: "Person[]", description: "People, under `group`'s heading if given." },
  { name: "group", type: "string", description: "A heading over `people`." },
  {
    name: "dates",
    type: "boolean",
    description: 'Days first, under "Date": Today and Tomorrow, then what the query names (`tom`, `next fri`, `dec 25`). Needs `defineDateMentions()`.',
  },
  { name: "empty", type: "ReactNode", default: '"No results"', description: "Shown when nothing matches." },
  { name: "className", type: "string", description: "Classes for the menu." },
];

export const mentionSection: PropRow[] = [
  { name: "name", type: "string", description: "The heading. None for a list without headings." },
  { name: "items", type: "Mentionable[]", description: "The things to mention, filtered by what follows `@`." },
  {
    name: "search",
    type: "(query: string, signal: AbortSignal) => Promise<Mentionable[]>",
    description: "Finds them instead, asked again as the query changes; its order is kept.",
  },
];

export const mentionable: PropRow[] = [
  { name: "id", type: "string", description: "Stored in the mention's `attrs.id`." },
  { name: "kind", type: "string", description: "`person`, `group`, `page`, `issue`, `project`, `channel`, `date`, or a kind of your own." },
  { name: "label", type: "string", description: "Shown, and stored as the mention's label." },
  { name: "detail", type: "string", description: "Muted text after the label." },
  { name: "avatar", type: "string", description: "A person's picture's URL. Their initial shows without one." },
  {
    name: "icon",
    type: "ReactNode",
    description: "An emoji, which the mention shows too, or a node for the row, such as a status. The kind's icon shows without one.",
  },
  { name: "identifier", type: "string", description: "A short reference before the label, such as `ENG-123`." },
  { name: "status", type: "string", description: "Kept on the mention as `data-status`, for styling." },
  { name: "url", type: "string", description: "Where it lives, kept on the mention." },
  { name: "badge", type: "string", description: "A word after the label in a pill: `Agent`." },
];

export const person: PropRow[] = [
  { name: "id", type: "string", description: "Stored in the mention's `attrs.id`." },
  { name: "name", type: "string", description: "Shown, and stored as the mention's label." },
  { name: "avatar", type: "string", description: "A picture's URL. Their initials show without one." },
  { name: "detail", type: "string", description: "Shown after the name, such as a team." },
];

export const formattingToolbarProps: PropRow[] = [
  {
    name: "marks",
    type: "string[]",
    default: "Bold, italic, underline, strikethrough, code",
    description: "The marks to offer, in order. Marks the schema lacks are left out.",
  },
  { name: "className", type: "string", description: "Classes for the toolbar." },
  { name: "children", type: "ReactNode", description: "More buttons, after the marks." },
];

export const bubbleToolbarProps: PropRow[] = [
  { name: "marks", type: "string[]", description: "The marks to offer, in order. Marks the schema lacks are left out." },
  {
    name: "onLink",
    type: "(view: EditorView) => void",
    description: "Opens your link popover for the selection. The Link button shows when this is set and the schema has links.",
  },
  {
    name: "placement",
    type: '"after" | "above"',
    default: '`"after"`',
    description:
      "Where it opens: `after`, a card below and right of where the selection ends, as Notion's; `above`, a bar centred over the selection, as Linear's.",
  },
  { name: "offset", type: "number", default: "`16` after, `8` above", description: "Its distance from the selection, in pixels." },
  {
    name: "onComment",
    type: "(view: EditorView) => void",
    description: "Comments on the selection: anchor a thread to it and open your composer. The Comment button shows when this is set, in the comment mode too.",
  },
  { name: "actions", type: "ReactNode", description: "Your actions after the formatting." },
  {
    name: "children",
    type: "ReactNode",
    description:
      "Your own buttons in place of the default row: `BlockMenu`, `MarkButtons`, `LinkButton`, `EquationButton`, `ClearFormattingButton`, in any order.",
  },
  { name: "className", type: "string", description: "Classes for the toolbar." },
];

export const blockHandleProps: PropRow[] = [
  { name: "slash", type: "boolean", default: "`true`", description: "Whether + types `/` in the new block, to open a slash menu." },
  { name: "className", type: "string", description: "Classes for the handle." },
  {
    name: "onComment",
    type: "(block: BlockRange, view: EditorView) => void",
    description: "Comment on the block, from its menu and ⌘⇧M: open your thread, say with `addComment`.",
  },
  { name: "onSuggestEdits", type: "(block: BlockRange) => void", description: "Suggest edits to the block, from its menu and ⌘⇧⌥X." },
  {
    name: "lastEdited",
    type: "(block: BlockRange) => LastEdited | null",
    description: "Who last edited the block and when, for the menu's footer: `{ name, avatar?, when }`.",
  },
  {
    name: "linkTo",
    type: "(id: string) => string",
    default: "this page with `#id`",
    description: "The address Copy link to block (⌘⌃L) copies, from the block's id.",
  },
  { name: "palette", type: "Palette", default: "`palette` from color-palette", description: "The colors the menu's Color offers." },
  {
    name: "children",
    type: "ReactNode",
    description: "More actions in their own group of the menu: `EditorMenuItem`s, which read the block from `useBlockMenu()`.",
  },
];

export const blockHandleParts: string[][] = [
  ["`BlockHandle.Root`", "The handle's state (`useBlockHandle`). Adds `defineBlockHandle` while mounted, and renders nothing of its own."],
  [
    "`BlockHandle.Positioner`",
    'A Base UI popover at the left of the block under the pointer, centred on its first line, fading between blocks by `--editor-handle-duration`. `data-slot="block-handle"`.',
  ],
  ["`BlockHandle.Add`", "+ with its tooltip: adds a block below (⌥-click, above), another item beside a list item; it types `/` in it unless `slash={false}`."],
  [
    "`BlockHandle.Menu`",
    "The block's menu, open while the handle's is. The click that ends a press on ⋮⋮ (not the press, which may start a drag) or ⌘/ opens it, and selects the block.",
  ],
  ["`BlockHandle.Drag`", "⋮⋮ with its tooltip: drags the block, and is the menu's trigger."],
  ["`BlockHandle.MenuContent`", "The menu's popup, to the handle's left, filtered by a search field: `BlockMenuItems`, or items of yours in a `Menu.List`."],
  [
    "`BlockMenuItems`",
    "From `block-menu`: Turn into, Color (or a code block's caption, wrap and language), Copy link, Duplicate, Move, Delete, Comment, your actions, and who last edited the block. `BlockActionsButton` opens the same menu from a ⋯ button.",
  ],
  ["`useBlockMenu()`", "Inside the menu: the `block` it acts on, whether it is `open`, and the search `query`."],
  [
    "`useBlockMenuKeys(options)`",
    "⌘⌃L, ⌘⇧M and ⌘⇧⌥X without the menu, and a page opened at `#id` scrolling to the block. `BlockHandle` binds them; call it beside a handle of your own.",
  ],
];

export const blockHandleHeadlessParts: string[][] = [
  ["`BlockHandle.Root`", "Gives the parts the handle: `value` is `useBlockHandle()`. Renders and positions nothing."],
  [
    "`BlockHandle.Add`",
    'A `<button>`, `data-slot="block-handle-add"`: adds a block below the handle\'s (⌥-click, above) and puts the cursor in it; `insertText` types into it.',
  ],
  [
    "`BlockHandle.Drag`",
    'A `<button>`, `data-slot="block-handle-drag"` and `data-dragging`: drags the block, and a click selects it and opens the menu. `render={<Menu.Trigger />}` makes it the menu\'s trigger.',
  ],
];

export const autocompleteMenuParts: string[][] = [
  [
    "`AutocompleteMenu.Root`",
    "The menu's state: `trigger` (the characters its list starts with), `openWhenEmpty` and `openWhilePending`. Renders nothing; `useAutocompleteMenu()` reads it for a popover of your own.",
  ],
  [
    "`AutocompleteMenu.Positioner`",
    "A Base UI popover under the query's chip: `side`, `anchor`, `sideOffset`, `alignOffset`, `followChip`, `clearance` and `collisionBoundary`, or a `MenuPlacement` around it. Focus stays in the text.",
  ],
  ["`AutocompleteMenu.Popup`", "The card, by the `--editor-menu-*` tokens, its list scrolling with faded edges. `menu` names it for a style (`data-menu`)."],
  ["`AutocompleteMenu.List`", "The listbox. Its children are each option's `Item`, `(option) => …`, or a `Collection` and what follows it in the scroll."],
  ["`AutocompleteMenu.Collection`", "The options under their sections' headings, a line between sections, and a slow source's `Pending` rows in its section."],
  [
    "`AutocompleteMenu.Item`",
    "One option's row, highlighted by the keys (`data-focus-visible`) or the pointer. Its content is yours, such as `MenuRow` or the slash menu's `BlockRow`.",
  ],
  ["`AutocompleteMenu.Empty`", "Shown when nothing matches, with `openWhenEmpty`."],
  ["`AutocompleteMenu.Pending`", "Shown while a source answers, with `openWhilePending`; with `section`, at the end of that section."],
  ["`AutocompleteMenu.Footer`", "Below the list, outside its scroll, with a line over it."],
  ["`AutocompleteMenu.CloseItem`", "The row that closes the list, where its source sets `closeOption`, with a `hint` such as `esc`."],
  ["`AutocompleteMenu.Preview`", "The highlighted option's `preview`, beside the card, where a style shows previews."],
];

export const classNameOnly: PropRow[] = [{ name: "className", type: "string", description: "Classes for the popup." }];

export const linkPreviewProps: PropRow[] = [
  {
    name: "children",
    type: "(target: LinkPreviewTarget) => ReactNode | Promise<ReactNode>",
    description:
      "What the card holds for a link (`href`, `text`) or a mention (`id`, `mentionKind`, `label`). Called once per link or mention, as the pointer comes to rest on it. Null for no card.",
  },
  { name: "fallback", type: "ReactNode", description: "Shown in a card whose promise from `children` is still loading after `maxWait`." },
  {
    name: "maxWait",
    type: "number",
    default: "`1000`",
    description: "How long past `delay` a card waits for a slow lookup before it opens with `fallback`, in ms.",
  },
  { name: "delay", type: "number", default: "`500`", description: "How long the pointer rests before the card opens, in ms." },
  { name: "closeDelay", type: "number", default: "`150`", description: "How long the pointer may be off the link and the card before it closes, in ms." },
  { name: "className", type: "string", description: "Classes for the card." },
];

export const pagePreviewProps: PropRow[] = [
  { name: "content", type: "Content", description: "The page's content: HTML, ProseMirror JSON or a node. A new value redraws it." },
  { name: "label", type: "string", description: "The page's name, for assistive technology." },
  { name: "extension", type: "Extension", default: "`defineBasicExtension()`", description: "The page's extensions, so its blocks draw as on the page." },
  { name: "className", type: "string", description: "Classes for the preview; `--page-preview-width` and `--page-preview-height` size it (16rem by 10rem)." },
];

export const findBarProps: PropRow[] = [
  { name: "replace", type: "boolean", default: "`true`", description: "Whether to show the replace field and buttons." },
  { name: "className", type: "string", description: "Classes for the bar." },
];

export const codeLanguageMenuProps: PropRow[] = [
  { name: "languages", type: "readonly CodeLanguage[]", default: "`CODE_LANGUAGES`", description: "The languages to offer." },
  { name: "onPick", type: "(language: string) => void", description: "Hears each choice, to start the next block in it." },
  { name: "className", type: "string", description: "Classes for the popup." },
];

export const emojiPickerButtonProps: PropRow[] = [
  { name: "children", type: "ReactNode", description: "The button's content, such as an icon." },
  { name: "aria-label", type: "string", default: '`"Emoji"`', description: "The button's accessible name." },
  { name: "side", type: '"top" | "bottom"', default: '`"top"`', description: "Which side of the button the picker opens on." },
  { name: "align", type: '"start" | "center" | "end"', default: '`"start"`', description: "How the picker lines up with the button." },
  {
    name: "frequent",
    type: "number | false | readonly string[]",
    default: "`16`",
    description: "A Frequently used section first: how many it shows, which ones, or `false` for none.",
  },
  { name: "className", type: "string", description: "Classes for the button." },
];

export const tableCommands: [string, string][] = [
  ["insertTable({ rows, columns, headerRow })", "Inserts a table at the selection; with `headerRow`, its first row is header cells."],
  ["toggleTableHeader(tablePos, axis)", "Turns a table's header row or header column on or off, with prosemirror-tables' `toggleHeader`."],
  [
    "selectTableLine(tablePos, line), actOnTableLine(tablePos, line, action)",
    "Selects a whole row or column, or inserts before or after it, duplicates, clears or deletes it, as one undo step.",
  ],
  ["appendTableLine(tablePos, axis)", "Adds a row or column at the end."],
  [
    "moveTableLine(tablePos, line, to)",
    "Moves a row or column, with prosemirror-tables' `moveTableRow` or `moveTableColumn`. A header row or column stays first. What dropping a dragged grip does.",
  ],
  ["exitTable", "Leaves the table for the block after it, or a new paragraph when nothing follows."],
  [
    "resizeTable(tablePos, { row, column })",
    "Adds rows and columns at the end, or with negative counts removes up to that many trailing empty ones; one undo step. What dragging a + bar or the corner does when it ends.",
  ],
  [
    "previewTableResize(tablePos, { row, column } | null)",
    "Shows what `resizeTable` would do as decorations in this editor alone, without changing the document; `null` ends it. What a + bar shows while it is dragged.",
  ],
];

export const tableTokens: string[][] = [
  ["`--editor-table-width`", "`100%`", "The table's width; never narrower than its columns. `0px` makes it as wide as its columns."],
  ["`--editor-table-column-width`", "`100px`", "A column's width until it is dragged."],
  ["`--editor-table-cell-padding`", "`0.25rem 0.5rem`", "A cell's padding."],
  [
    "`--editor-table-header-background`, `-foreground`, `-font-weight`",
    "a light fill, `inherit`, `600`",
    "Header cells. Keep the background opaque: rows pass under a header row that stays in view.",
  ],
  ["`--editor-table-header-stuck-shadow`", "a 1px rule", "Under the header row while it stays in view."],
  ["`--editor-table-sticky-top`", "`0px`", "How far below the top of the scrolling box a header row stays: room for a bar of your own."],
  ["`--editor-table-resize-width`, `-color`", "`2px`, the accent", "The line on a column's border while it can be dragged."],
  ["`--editor-table-scrollbar-color`", "`auto`", "The scroll area's `scrollbar-color`."],
  ["`--editor-table-breakout-start`, `-end`", "`content-start`, `content-end`", "On a page, the grid lines the scroll area spans."],
  ["`--editor-table-breakout-inset-start`, `-end`", "`0px`", "The scroll area's padding at each end."],
];

export const pageTokens: string[][] = [
  ["`--editor-page-content-width`", "`100%`", "The text column's width, at most."],
  ["`--editor-page-wide-width`", "the content width", "How wide a `wide` block is, at most."],
  ["`--editor-page-gutter`", "`0px`", "The room at each edge of the page."],
  ["`--editor-page-inset`", "(read only)", "The text column's distance from the page's edge."],
];

export const pageAttrs: string[][] = [
  ["`fullWidth`", "`false`", "The text column widens to the page, less its gutters."],
  ["`cover`", "`null`", "An image's URL, drawn across the top of the page."],
  ["`coverPosition`", "`50`", "Which part of a tall cover shows, from `0` (its top) to `100`."],
  ["`icon`", "`null`", "An emoji, or an image's URL."],
  ["`font`", '`"default"`', 'The typeface: `"default"`, `"serif"` or `"mono"`.'],
  ["`smallText`", "`false`", "The text is set a size smaller."],
];

export const pageHeaderTokens: string[][] = [
  ["`--editor-page-cover-height`", "`30vh`", "The cover's height."],
  ["`--editor-page-icon-size`", "`78px`", "The icon's size."],
  ["`--editor-page-icon-overlap`", "about half the icon", "How far the icon sits over the cover's lower edge."],
  ["`--editor-page-header-padding`", "`80px`", "Without a cover, the room above Add icon and Add cover."],
  ["`--editor-page-icon-padding`", "the header padding", "Without a cover, the room above the icon."],
  ["`--editor-page-title-size`, `-weight`", "`2.5rem`, `700`", "The title's size and weight."],
  ["`--editor-page-font-serif`, `-mono`", "`ui-serif, …`, the mono font", "The Serif and Mono typefaces."],
  ["`--editor-page-small-font-size`", "`0.875rem`", "The text's size with Small text."],
];

export const pageHeaderProps: PropRow[] = [
  { name: "covers", type: "PageCover[]", default: "`PAGE_COVERS`", description: "The covers the gallery offers, and Add cover picks from: `{ label, url }`." },
  { name: "className", type: "string", description: "Classes for the header." },
];

export const pageHeaderParts: [string, string][] = [
  [
    "PageHeader.Root",
    "The header, taking `usePageHeader()` as `value`, on the page's grid: `data-cover`, `data-icon`, `data-full-width` and `data-repositioning` as they apply. Put it just before `Editor.Content`.",
  ],
  [
    "PageHeader.Cover",
    "The cover image at its position. While repositioning, a vertical slider: drag, or ↑ and ↓, then Enter keeps it and Escape puts it back.",
  ],
  ["PageHeader.Icon", "The icon, an emoji or an image, hidden from assistive technology; put it in a button that says what it does."],
  ["usePageHeader()", "The header's state, for `PageHeader.Root`: the settings, `set`, and `reposition()`, `savePosition()` and `cancelReposition()`."],
  ["usePageAttrs()", "Anywhere in the editor: the settings and `set`, for a settings menu."],
  ["PageHeaderLabels", "The cover slider's name and value text for another language: a context taking any of its words, English for the rest."],
  ["pageTitleOf(state)", "From `@editor-components/page`: the title as text, for a tab or a breadcrumb; null without a title node."],
];

export const tableKeys: string[][] = [
  ["Tab, Shift+Tab", "Moves to the next or previous cell"],
  ["Tab in the last cell", "Adds a row"],
  ["↓ in the last row, → at the end of the last cell", "Leaves the table, starting a paragraph after it when it ends the page"],
];

export const mathCommands: [string, string][] = [
  ["insertMathInline, insertMathBlock", "Inserts an equation and opens it."],
  ["openMath(pos, select?)", "Opens the equation at a position, the cursor at its TeX's start or end, or all of it selected."],
  ["setMathSource(latex)", "Changes the open equation's TeX, only the characters that differ; fails on the TeX it has."],
  [
    "closeMath, closeMathTo(exit)",
    'Closes it as Escape does (after an inline equation, a block selected), or with the cursor `"before"` or `"after"` it, or the equation `"select"`ed.',
  ],
  ["mathEditingOf(state)", "The open equation: its position, TeX and edit mode."],
];

export const embed: string[][] = [
  ["A link pasted on an empty line", "A Paste as menu: Embed, Bookmark or URL"],
  ["`/embed`", "An empty embed, with a field for its link"],
  ["Click, or an arrow key from the line beside it", "Selects it; its frame then takes the pointer"],
  ["Dragging a side, or the bottom of a frame without a fixed shape", "Resizes it"],
  ["⌘⌥M", "Goes to and from the caption"],
  ["Enter in a caption, or on a selected block", "A new line below it"],
];

export const embedProviders: string[][] = [
  ["`embed-provider-youtube`", "`youtube`", "`watch?v=`, `youtu.be/`, `shorts/`, `live/`; played from youtube-nocookie.com"],
  ["`embed-provider-vimeo`", "`vimeo`", "`vimeo.com/<id>`, unlisted `vimeo.com/<id>/<hash>`; asked not to track"],
  ["`embed-provider-loom`", "`loom`", "`loom.com/share/<id>`"],
  ["`embed-provider-figma`", "`figma`", "Design, prototype, FigJam and slides links"],
  ["`embed-provider-codepen`", "`codepen`", "`codepen.io/<user>/pen/<id>`, showing its result"],
  ["`embed-provider-google-maps`", "`googleMaps`", "Places, searches and `@lat,lng` links, with no API key"],
  ["`embed-provider-spotify`", "`spotify`", "Tracks, albums, playlists, episodes, shows and artists"],
  ["`embed-provider-x`", "`x`", "Posts (`x.com/<user>/status/<id>`), through X's embed page"],
];

export const embedProviderFields: PropRow[] = [
  { name: "name", type: "string", description: 'A stable id, given as `data-provider`: `"youtube"`.' },
  { name: "title", type: "string", description: 'Its name for people: "View on YouTube".' },
  {
    name: "match",
    type: "(url: URL) => { src, aspectRatio?, height? } | null",
    description: "The frame for an `https:` link it takes, or null. A `src` that isn't `https:` is refused.",
  },
  {
    name: "sandbox",
    type: "string[]",
    description: "The frame's `sandbox` allowances. `allow-top-navigation`, `allow-modals` and `allow-downloads` are dropped.",
  },
  { name: "allow", type: "string[]", description: "Features the frame may use, by name (`fullscreen`), for its own origin only." },
];

export const embedCommands: [string, string][] = [
  ["insertEmbed(url)", 'Inserts an embed of a link. `insertMedia("embed")` inserts an empty one with its picker open, as `/embed` does.'],
  ["insertBookmark(url)", "Inserts a bookmark card."],
  ["setEmbedAttrs(attrs, pos?)", "Changes an embed's width, height or alignment (`start`, `center`, `end`), or a bookmark's card; never its link."],
  [
    "pasteAs(kind, link)",
    "Turns a link pasted alone on its line (`{ from, to, url }`, as `pastedLinkOf` gives it) into an embed or a bookmark: what the paste menu's Embed and Bookmark run.",
  ],
  ["convertEmbed(to, pos)", "Shows an embed as a bookmark, or a bookmark as an embed."],
];

/** The commands every media block shares, from `@editor-components/media`. */
export const mediaCommands: [string, string][] = [
  ["setMediaLink(url, attrs?, pos?)", "Gives a block a link from its picker; a link another kind claims (a YouTube link to a video) turns it into that kind."],
  [
    "setMediaAttrs(attrs, pos?), setMediaAlign(align, pos?)",
    'Changes a block\'s width (pixels, or `"100%"` to fill the column), alignment (`start`, `center`, `end`) or other attributes; it stays selected; it fails when the block has every attribute given. `setBlockWidth("wide" | "full" | null, pos)` from `@editor-components/extensions/block-width` sets its `layout` past the text column.',
  ],
  ["openMediaPicker, openMediaPickerAt(pos), closeMediaPicker", "Opens the selected block's picker, or the one at `pos`, selecting it; closes it."],
  [
    "editMediaCaption, editMediaCaptionAt(pos), toggleMediaCaption",
    "Goes to the selected block's caption, or that of the block at `pos`; ⌘⌥M, to it and back.",
  ],
  ["removeMedia, removeMediaAt(pos)", "Removes the selected block, or the one at `pos`."],
  [
    "uploadMedia(view, files, options?), replaceMedia(view, file, pos?)",
    "Uploads files as the blocks that take them, each in at once, or as a block's new source in one undo step.",
  ],
  ["retryMediaUpload(view, pos?)", "Uploads a failed block's file again."],
];

export const videoOptions: PropRow[] = [
  {
    name: "upload",
    type: "(file: File, { onProgress, signal }) => Promise<{ src: string }>",
    default: "the app's `defineMediaUpload`, else `readAsDataURL`",
    description: "Where a pasted, dropped or chosen file uploads, returning the URL the video keeps, in the shape of `defineMediaUpload`.",
  },
  { name: "accept", type: "(file: File) => boolean", default: "any `video/*`", description: "Which files are videos to take." },
];

export const videoInput: string[][] = [
  ["/ menu, Video", "An empty video block, its picker open: Upload or Link"],
  ["A link to a video file in the picker", "The file, in the browser's player"],
  ["A video site's link in the picker", "An embed, when a provider given to `defineEmbed({ providers })` takes it"],
  ["Pasting or dropping video files", "Each goes in at once, showing the file and its progress, and takes its address when the upload is done"],
  ["Pasting a video file's address on an empty line", "The video, as a block"],
  ["Click, or an arrow key from the line beside it", "Selects it; the player then takes the pointer"],
  ["⌘⌥M", "Goes to and from the caption"],
  ["Enter in a caption, or on a selected block", "A new line below it"],
];

export const mathKeys: string[][] = [
  ["Typing", "Edits the TeX, previewed", "Edits the TeX, previewed"],
  ["Enter or Escape", "Closes it, cursor after it", "Closes it, block selected"],
  ["Shift+Enter", "Closes it", "New line"],
  ["← at the start, → at the end", "Leaves on that side", "↑ on the first line, ↓ on the last"],
  ["Backspace in an empty equation", "Removes it", "An empty line"],
];

export const imageOptions: PropRow[] = [
  {
    name: "upload",
    type: "(file: File, { onProgress, signal }) => Promise<{ src: string }>",
    default: "the app's `defineMediaUpload`, else `readAsDataURL`",
    description: "Where a pasted, dropped or chosen file uploads, returning the URL the image keeps, in the shape of `defineMediaUpload`.",
  },
  { name: "accept", type: "(file: File) => boolean", default: "any `image/*`", description: "Which files are images to take." },
  {
    name: "naturalWidth",
    type: "boolean",
    default: "`false`",
    description:
      "Leave `width` unset as a file or link goes in, so the image shows at its own width (never wider than the column) until resized; its shape is still stored. By default the measured width is stored.",
  },
];

export const imageInput: string[][] = [
  ["/ menu, Image", "An empty image block, its picker open: Upload or Link, then alt text"],
  ["Pasting or dropping image files", "Each goes in at once, showing the file and its progress, and takes its address when the upload is done"],
  ["Pasting an image's address on an empty line", "The image, as a block"],
  ["Pasting HTML with images", "`<figure>` and lone `<img>` as blocks, `<img>` among words inline"],
];

export const imageKeys: string[][] = [
  ["Click, or an arrow key from the line beside it", "Selects the image whole"],
  ["Alt+F10 with an image selected", "Moves focus to its toolbar; Escape goes back"],
  ["⌘⌥M", "To the caption, and back to the image"],
  ["Enter in the caption, or with the image selected", "A new line below the image"],
  ["Backspace at the caption's start", "Selects the image"],
  ["Backspace or Delete with the image selected", "Removes it"],
];

export const columnsInput: string[][] = [
  ["/ menu, 2 columns to 5 columns", "A row of empty columns in place of an empty line, the cursor in the first"],
  ["Dragging a block by its handle past another block's right edge, or well past its left", "A line down that side; dropped, the two blocks side by side"],
  ["Dragging a block into the gap beside a column, or past the row's edge", "A new column there, the others giving it an equal share"],
  ["Dragging the line in the gap between two columns", "Shares the row between the two; stored when the drag ends"],
  ["Moving a column's last block out", "The column goes; a row left with one column gives way to its blocks"],
];

export const columnsKeys: string[][] = [
  ["Arrows at a column's first or last line", "To the column before or after, in reading order"],
  ["Backspace at the start of a column", "Joins its first line to the end of the column before"],
];

export const columnsCommands: [string, string][] = [
  ["insertColumns(count)", "Inserts a row of `count` empty columns, with the cursor in the first."],
  ["wrapInColumns(count)", "Puts the selected blocks in the first of `count` columns. Not inside columns."],
  [
    "placeBeside({ from, to, target, side })",
    "Moves the blocks from `from` to `to` beside the block or column at `target`, on its `left` or `right`. Fails where the target's parent can't hold a row in its place, such as a captioned code block's figure.",
  ],
  ["setColumnWidths(widths, listPos)", "Sets the shares of the row at `listPos`'s columns, scaled to sum to 1; fails when they are those already."],
  [
    "previewColumnWidths(listPos, widths | null)",
    "Shows the row at `listPos` at `widths` while a resize is dragged, as a decoration that edits nothing; `null`, or any edit, clears it, and widths already shown dispatch nothing. `useColumnResize` previews at most once a frame, drops the preview on a cancelled drag, and stores nothing for a drag released where it started. `columnWidthsPreviewOf(state)` reads it.",
  ],
];

export const imageCommands: [string, string][] = [
  ['insertMedia("image", attrs?)', "Inserts an image block, selected; with no `src`, its picker opens. The same command inserts a `video` or a `file`."],
  ["insertImageInline({ src, alt })", "Inserts an image in the line."],
  [
    "setMediaAttrs(attrs, pos?, name?)",
    "Changes some of a media block's attributes (`src`, `alt`, `width`, `align`), the selected one by default; `name` (`\"image\"`) limits it to one kind and types `attrs` as that kind's.",
  ],
];

export const codeKeys: string[][] = [
  ["` ``` `", "A code block"],
  ["Tab, Shift+Tab", "Indents or outdents the lines the selection touches"],
  ["Enter", "A new line at the current line's indent"],
  ["Backspace at the start", "Turns the block into a paragraph, keeping its lines"],
  ["⌘Enter", "Leaves the block"],
  ["⌘⌥C", "Makes the block code"],
  ["⌘⌥M", "Goes to the caption, starting one; from the caption, back to the code, taking an empty one away"],
  ["Enter, Escape in a caption", "A new line after the block; back to the code"],
  ["Backspace at the start of a caption", "Takes an empty caption away, or goes back to the code"],
];

export const codeCommands: [string, string][] = [
  [
    "setCodeBlock, setCodeLanguage(language, pos?)",
    "Makes the block code, or sets a block's language: the one at `pos`, or the cursor's. Fails on the language the block has.",
  ],
  ["indentCode, outdentCode, newlineKeepingIndent", "Tab, Shift+Tab and Enter inside a block."],
  ["codeBlockToParagraph", "Turns the block back into paragraphs."],
  ["deleteCodeBlock, deleteCodeBlockAt(pos)", "Deletes the cursor's block, or the one at `pos`, the cursor going to the one that takes its place."],
  [
    "openCodeLanguageMenu, openCodeLanguageMenuAt(pos), closeCodeLanguageMenu",
    "Opens the cursor's block's language menu, or that of the block at `pos`, or closes it.",
  ],
  [
    "setCodeCaption(caption, pos?), toggleCodeCaption, toggleCodeCaptionAt(pos)",
    'Sets a block\'s caption (`""` for an empty one, `null` to take it away), or does what ⌘⌥M does. `defineCodeBlock({ captions: false })` leaves captions out, for a schema without their nodes. A caption is a node: a `code_figure` holds the `code_block` and its `code_caption`, written as `<figure>` with a `<figcaption>`, so its words undo and sync as text. It fails when the caption is already that, or there is none to take away.',
  ],
  ["CODE_LANGUAGES", "The languages a menu offers, each `{ id, label }`. A language is stored in lower case with its alias resolved (`ts` is `typescript`)."],
  [
    "normalizeLanguage(text), languageLabel(id)",
    'For a header of your own, without React: what to store for a typed or pasted language (`" TS "` is `"typescript"`), and its name (`"TypeScript"`).',
  ],
  [
    "setCodePreview(mode, pos?), codePreviewOf(node)",
    'From `@editor-components/mermaid`: shows a diagram\'s code, its diagram or both (`"code"`, `"preview"`, `"split"`).',
  ],
  [
    "downloadDiagram(svg, options), zoomDiagram(zoom, dir)",
    "From `@editor-components/mermaid`: a drawn diagram saved as an SVG, PNG or JPEG; and its zoom, by halves from 50% to 400%.",
  ],
];

export const emojiInput: string[][] = [
  ["`:smile:`", "😄, when the closing colon is typed"],
  ["`:smi`", "The `:` menu, with emoji whose shortcodes or keywords match"],
  ["`:)`", "Text; the menu closes, so Enter reaches the editor"],
  ["Backspace right after a conversion", "The shortcode again"],
];

export const blockSelectionKeys: string[][] = [
  ["Escape", "Selects the block with the cursor, or the blocks the selection is in"],
  ["Shift+↑, Shift+↓", "Grows or shrinks the selected blocks; past a list's edge, takes in the list"],
  ["↑, ↓", "Selects the block above or below"],
  ["Shift-click", "Selects up to the clicked block"],
  ["⌘A, twice", "Selects every block, once the block's text is all selected"],
  ["Drag from the margin, or the editor's padding", "Selects the blocks the box crosses"],
  ["Return", "Puts the cursor at the end of the last block"],
  ["Delete, Backspace", "Deletes the blocks"],
  ["Typing", "Does nothing, as in Notion; with `defineBlockSelection({ typingReplaces: true })`, replaces the blocks with what you type"],
  ["⌘C, ⌘X, ⌘D, ⌘⇧↑, ⌘⇧↓", "Copies, cuts, duplicates and moves them"],
];

export const findKeys: string[][] = [
  ["⌘F", "Opens find and selects the find field. Selected text becomes the query."],
  ["Return, Shift+Return", "The next or previous match, in the find field"],
  ["⌘G, Shift+⌘G", "The next or previous match"],
  ["Return, ⌘Return", "Replaces the current match, or every match, in the replace field"],
  ["Escape", "Closes find, selects the current match and returns focus to the text"],
];

export const findCommands: [string, string][] = [
  ["openFind, openFindWith(query)", "Opens find, or find for `query`; a find bar's field takes focus."],
  ["setFindQuery(query, options?)", "Looks for `query`, with `{ caseSensitive, wholeWord, regex }`."],
  ["findNext, findPrev", "prosemirror-search's commands: select the next or previous match, wrapping around."],
  ["setFindReplacement(text)", "Sets what a match is replaced with, kept in find's state."],
  ["replaceMatch, replaceAllMatches", "Replace the selected match with it and select the next, or replace every match in one undo step."],
  ["closeFind", "Closes find, leaving the current match selected. The query is kept for next time."],
  ["findOf(state)", "`{ open, query, replacement, options, matches, current, error }`."],
];

export const styleSheets: string[][] = [
  ["`tokens.css`", "Only custom properties (`--editor-*`), on `:where(:root)`", "Nothing. Sets defaults any rule of yours overrides"],
  [
    "`base.css`, each package's `styles.css`",
    'Rules under `:where([data-slot="editor-content"])`, in `editor-components.*` layers',
    "Only the editor's text, below any unlayered rule of yours",
  ],
  ["`content.css`", "`base.css` and every package's `styles.css`", "The same, for every package at once"],
  ["`theme.css`", "Tailwind v4 `@theme inline` entries", "Nothing until a class such as `bg-editor-menu-background` is used"],
  ["`shadcn.css`", "Only custom properties, on `:where(:root)`", "Nothing. Points the tokens at shadcn/ui's variables"],
  ["`tokens.stylex`", "`stylex.defineVars`, compiled by StyleX", "Nothing. Use in place of `tokens.css`"],
];

export const packageStyleSheets: string[][] = [
  ["`@editor-components/react/base.css`", "The text: paragraphs, headings, lists, quotes, code, dividers, links, the selection"],
  [
    "`@editor-components/extensions/styles.css`",
    "Flat lists, to-dos, toggles, callouts, highlights, the empty block's hint, the gap cursor, the drop indicator, focus mode, invisible characters",
  ],
  ["`@editor-components/code-block/styles.css`", "A code block's header, line numbers, caption and preview"],
  [
    "`@editor-components/table/styles.css`",
    "A table's scroll area, a page's breakout, the sticky header row and a resize being previewed. `base.css` draws the cells, header cells and resize handle, prosemirror-tables' own",
  ],
  ["`@editor-components/media/styles.css`", "Images, videos and files: frame, caption, resize handles, uploads, placeholder"],
  ["`@editor-components/embed/styles.css`", "Embeds and bookmarks (with media's)"],
  ["`@editor-components/math/styles.css`", "Equations (with `katex.css`, KaTeX's own)"],
  ["`@editor-components/mentions/styles.css`", "Mentions"],
  ["`@editor-components/columns/styles.css`", "Rows of columns"],
  ["`@editor-components/page/styles.css`", "A page's grid, header, typeface and title"],
  ["`@editor-components/toc/styles.css`", "The table of contents block, by the `--editor-toc-*` tokens, and the heading it scrolls to"],
  ["`@editor-components/mermaid/styles.css`", "A Mermaid diagram under its code block"],
  ["`@editor-components/message/styles.css`", "A message's text and the caret while it streams"],
  ["`@editor-components/autocomplete/styles.css`", "The `/`, `@` or `:` being typed while its menu is open"],
  ["`@editor-components/block-selection/styles.css`", "The tint over selected blocks"],
  ["`@editor-components/collaboration/styles.css`", "Other people's cursors and selections"],
  ["`@editor-components/comments/styles.css`", "Commented text"],
  ["`@editor-components/review/styles.css`", "Suggested edits"],
];

export const styleLayers: string[][] = [
  ["`editor-components.tokens`", "`tokens.css` and `shadcn.css`"],
  ["`editor-components.base`", "`base.css`"],
  ["`editor-components.<package>`", "That package's `styles.css`: `editor-components.table`, `editor-components.media`, `editor-components.extensions`, …"],
  ["`editor-components.styles`", "The looks: `@editor-components/react/styles/<name>.css`"],
];

export const packages: string[][] = [
  ["`@editor-components/core`", "Extensions, `union`, facets, commands and helpers. No UI."],
  ["`@editor-components/extensions`", "Nodes, marks, keys and input rules, one extension per feature."],
  ["`@editor-components/react`", "Headless parts and hooks, and the tokens and stylesheets."],
  ["`@editor-components/table`", "Tables, and row and column controls for React."],
  [
    "`@editor-components/page`",
    "A page's grid, with room past the text column, a title node, its settings on the `doc` node (full width, cover, icon, typeface, small text), and a header for React.",
  ],
  ["`@editor-components/math`", "Inline and block equations, rendered with KaTeX."],
  ["`@editor-components/media`", "Images, videos and files, with captions, resizing, alignment, a picker and uploads; the layer embeds share."],
  ["`@editor-components/character-count`", "Characters and words in the document or the selection, and a limit."],
  ["`@editor-components/block-selection`", "Blocks selected as blocks: from the keyboard, Shift-click or a box dragged from the margin."],
  ["`@editor-components/embed`", "Embeds in sandboxed frames, and bookmark cards."],
  ["`@editor-components/columns`", "Blocks side by side, made by dropping a block beside another, with widths you drag."],
  ["`@editor-components/code-block`", "Code blocks: languages, indenting, a header with a language menu."],
  ["`@editor-components/code-highlights`", "Syntax highlighting for code blocks."],
  ["`@editor-components/mermaid`", "Mermaid diagrams drawn from code blocks: the code, the diagram, or both."],
  ["`@editor-components/mentions`", "Mentions of people, pages, issues, channels and kinds of your own."],
  ["`@editor-components/emoji`", "`:shortcode:` emoji, a menu and a picker."],
  ["`@editor-components/find`", "Find and replace."],
  ["`@editor-components/autocomplete`", "Completions from sources that answer now or later."],
  ["`@editor-components/comments`", "Comment anchors that map through every change."],
  ["`@editor-components/review`", "The changes between two documents, with accept and reject."],
  ["`@editor-components/block-ids`", "Stable ids on blocks."],
];

export const toggleHeadingKeys: string[][] = [
  ["`#`, `##` or `###`, space, then `>` and space", "Makes the line a toggle heading"],
  ["Return at the end of the heading", "Starts the first block inside an open toggle heading, or a paragraph after a folded one"],
  ["⌘Return", "Folds or unfolds the toggle heading at the cursor"],
  ["Backspace at the start", "Makes it a plain heading, followed by the blocks that were inside"],
];

export const toggleHeadingCommands: [string, string][] = [
  [
    "setToggleHeading({ level })",
    "Makes the block at the cursor a toggle heading. A heading brings its section: the blocks up to the next heading of its level or higher.",
  ],
  ["unsetToggleHeading", "Makes the toggle heading at the cursor a plain heading, followed by what was inside."],
  ["isToggleHeading(state, level?)", "Whether the cursor is in a toggle heading's heading."],
  ["toggleFold(pos), isFolded(state, pos)", "Folds or unfolds a toggle, or reports whether it is folded. Toggle lists use the same two."],
];

export const toggleTokens: [string, string][] = [
  ["--editor-toggle-indent", "How far the blocks inside sit from the edge."],
  ["--editor-toggle-size, --editor-toggle-icon-size", "The arrow's button and its triangle."],
  ["--editor-toggle-gap", "The space between the arrow and the text."],
  ["--editor-toggle-radius, --editor-toggle-hover-background", "The button's corners, and its color under the pointer."],
  ["--editor-toggle-duration, --editor-toggle-easing", "How the triangle turns."],
  ["--editor-toggle-placeholder", "What an empty open toggle says, as a CSS string."],
];

export const tocFunctions: [string, string][] = [
  ["defineTableOfContents()", "The `table_of_contents` block, the headings as a facet, and the mark on the heading last scrolled to."],
  [
    "headingsOf(state), headingPos(state, heading)",
    "The headings, `[{ id, level, text }]`, kept as the document changes: an edit that adds, removes or changes none, typing above one included, gives the same array. `headingPos` is where one is now.",
  ],
  [
    "scrollToHeading(headingOrId, { behavior? })",
    "Puts the cursor at a heading's start, and the view scrolls it to the top, marked with `data-toc-target` until the next edit or selection. Focus the view first.",
  ],
  ["insertTableOfContents", "Puts a table of contents in place of the empty line, or after the block."],
  [
    "setTableOfContentsColor(color, pos?)",
    "Gives a table of contents, or the selected one, a text color: a palette's name or a CSS color, or `null` for the default. Fails on the color it has.",
  ],
  ["isHeading(type)", "Whether a node type is a heading: `heading`, or a node with a `level` in the `heading` group."],
];

export const tocTokens: string[][] = [
  ["`--editor-toc-font-size`", "`0.875em`", "The links' size"],
  ["`--editor-toc-foreground`", "`--editor-muted`", "Their color, unless the block has one (`setTableOfContentsColor`)"],
  ["`--editor-toc-indent`", "`1.5rem`", "How far in each level of depth goes"],
  ["`--editor-toc-underline`", "A faint line", "The line under each link's words"],
  ["`--editor-toc-hover`", "`--editor-menu-highlight`", "A link's background under the pointer"],
  ["`--editor-toc-target-background`", "A faint blue", "The selected block, and the heading a link scrolled to"],
  ["`--editor-heading-scroll-margin`", "`4rem`", "How far below the top the heading gone to lands"],
];

export const tocReact: [string, string][] = [
  [
    "defineTableOfContentsViews({ component?, filter? })",
    "Draws the block with React: `TableOfContentsView`, which `styles.css` draws, listing the headings `filter` keeps, or your own.",
  ],
  [
    "useTableOfContents({ filter?, behavior? })",
    "Inside the block's view: its headings (those `filter` keeps), color and labels, and `getLinkProps(heading)` for each link.",
  ],
  ["useHeadings()", "The headings, redrawn only when one changes."],
  ["useActiveHeading({ headings, line? })", "The heading being read: the last above a line a third of the way down. Watched with an IntersectionObserver."],
];

export const pageOutlineProps: PropRow[] = [
  {
    name: "container",
    type: "HTMLElement | null",
    description: "A positioned box to draw it in, such as the one around the page's scrolling area. By default, where it is.",
  },
  { name: "minHeadings", type: "number", default: "`2`", description: "Fewer headings than this, and it shows nothing." },
  { name: "label", type: "string", default: '`"Outline"`', description: "The outline's name, for screen readers." },
  { name: "className", type: "string", description: "Its place: it sits at the top right of its box." },
];

export const fileOptions: PropRow[] = [
  {
    name: "upload",
    type: "(file: File, { onProgress, signal }) => Promise<{ src: string }>",
    default: "the app's `defineMediaUpload`, else `readAsDataURL`",
    description: "Where a pasted, dropped or chosen file uploads, returning the URL the block keeps.",
  },
  {
    name: "accept",
    type: "(file: File) => boolean",
    default: "any file",
    description: "Which files become file blocks. Images and videos go to their own blocks first, when the editor has them.",
  },
];

export const mediaUploadOptions: PropRow[] = [
  {
    name: "upload",
    type: "(file: File, { onProgress, signal }) => Promise<{ src: string }>",
    description:
      "Where every pasted, dropped or chosen file goes, for image, video and file blocks alike. Returns the URL the block keeps; `onProgress({ loaded, total })` moves the block's progress, and `signal` aborts when the block is deleted or undone. A block's own `upload` option comes first.",
  },
];

export const fileInput: string[][] = [
  ["/ menu, File", "An empty file block, its picker open: Upload or Link"],
  ["Pasting or dropping a file", "A file block at once, with its name and size, showing the upload's progress"],
  ["Pasting or dropping an image", "An image block, when the editor has `defineImage()`"],
  ["An upload that fails", "The block stays and says so, with Retry"],
  ["A link in the picker", "The file at that address, named by its last path segment"],
  ["Click on the name", "Downloads the file, or opens it in a new tab when it is on another site"],
];

export const fileCommands: [string, string][] = [
  ['insertMedia("file", attrs?)', "An empty file block, selected, with its picker open; with `attrs`, that file."],
  ['setMediaAttrs(attrs, pos?, "file")', "Changes a file block's attributes: `{ name }` renames it."],
  ["formatFileSize(bytes)", "From `@editor-components/extensions/files`: a size as people read it, `18 B`, `24.5 KB`."],
];

export const characterCountOptions: PropRow[] = [
  {
    name: "maxCharacters",
    type: "number",
    description: "The most characters the document takes. A change past it doesn't happen; one that shortens a document already over it does.",
  },
  { name: "maxWords", type: "number", description: "The most words the document takes, held the same way." },
];

export const useCharacterCountResult: PropRow[] = [
  { name: "characters", type: "number", description: "Characters in the document, counted as people see them." },
  { name: "words", type: "number", description: "Words in the document, by the language's own word breaks." },
  { name: "selection", type: "{ characters, words } | null", description: "The same for the selection; null when nothing is selected." },
  { name: "maxCharacters", type: "number | null", description: "The character limit, or null without one." },
  { name: "maxWords", type: "number | null", description: "The word limit, or null without one." },
];

export const markdownEntries: string[][] = [
  [
    "`@editor-components/extensions/markdown`",
    "`defineExtensionsMarkdown()`: every node and mark in extensions, or each alone, such as `defineListMarkdown()`",
  ],
  ["`@editor-components/code-block/markdown`", "`defineCodeBlockMarkdown()`: code blocks and Mermaid"],
  ["`@editor-components/math/markdown`", "`defineMathMarkdown()`"],
  ["`@editor-components/table/markdown`", "`defineTableMarkdown()`"],
  ["`@editor-components/media/markdown`", "`defineMediaMarkdown()`: images, videos and files"],
  ["`@editor-components/embed/markdown`", "`defineEmbedMarkdown()`: embeds and bookmarks"],
  ["`@editor-components/mentions/markdown`", "`defineMentionsMarkdown({ kinds? })`"],
  ["`@editor-components/columns/markdown`", "`defineColumnsMarkdown()`"],
  ["`@editor-components/toc/markdown`", "`defineTableOfContentsMarkdown()`"],
  ["`@editor-components/page/markdown`", "`definePageMarkdown()`: the title and settings, as front matter"],
];

export const markdownNodes: string[][] = [
  ["Paragraph, heading, quote, divider", "`#`, `>`, `---`", "An empty paragraph"],
  ["Bullet and numbered lists", "`- `, `1. `", "A tight list with a to-do under one of its items reads back loose"],
  [
    "To-do",
    "`- [ ] `, `- [x] `",
    "Nothing; blocks nested under a to-do follow it, and a to-do in a numbered list splits it, the items after it keeping their numbers",
  ],
  ["Toggle list, toggle heading", "`:::toggle`", "Nothing"],
  ["Callout", "`:::callout{icon color}`; `> [!TIP]` reads as one", "Nothing"],
  ["Code block, Mermaid", "A fence with its language, then `{wrap caption}`; a caption reads as a `code_figure`", "Nothing"],
  [
    "Math",
    "`$x$`, `$$` blocks, in a quote or list too",
    "Spaces at either end; an empty equation in a line; one in a line right next to a letter or digit (`a$x$`) reads back as text",
  ],
  ["Table", "GitHub's table, `<br>` for a line break", "Merged cells, widths, a header column, alignment"],
  ["Image", "`![alt](src)`; `:::figure{width align}` with a caption", "Aspect ratio"],
  ["Video, file", "`:::video{src}`, `:::file{src name}`", "Aspect ratio"],
  ["Embed, bookmark", "`:::embed{url}`, `:::bookmark{url title}`", "An embed's aspect ratio"],
  ["Columns", "`::::columns` holding `:::column{width}`", "Nothing"],
  ["Table of contents", "`:::toc{color}`", "Nothing"],
  ["Mention", '`<span data-node="mention" data-id data-kind>`', "Nothing"],
  ["Page title and settings", "Front matter", "Nothing"],
  ["Bold, italic, strike, code, link, hard break", "`**`, `*`, `~~`, `` ` ``, `[text](href)`, `\\`", "Nothing"],
  ["Underline, subscript, superscript, color", "`<u>`, `<sub>`, `<sup>`, `<span data-color>`, `<mark data-background>`", "Nothing"],
  ["A block's id, alignment, color and width", "Not written", "All of them"],
];

export const markdownFunctions: [string, string][] = [
  [
    "markdownOf(state)",
    "The editor's `Markdown`, built from its rules as prosemirror-markdown builds a serializer and parser: `serialize(doc)` writes it, with front matter when a rule writes it, and `parse(text)` reads it. Throws when the editor has no Markdown rules.",
  ],
  ["new Markdown(schema, rules)", "The same, built without an editor. Its `serializer` and `parser` are prosemirror-markdown's own."],
  [
    "streamMarkdown(markdown)",
    "Reads Markdown as it arrives: `push(chunk)` gives the document so far, reading only the blocks still being written, and `done()` the document as `markdown.parse` reads it.",
  ],
  ["defineMarkdownPaste({ test? })", "Pasted plain text that `test` takes for Markdown (`looksLikeMarkdown` by default) becomes blocks."],
  ["defineMarkdownCopy()", "The clipboard's plain text is what was copied, as Markdown."],
  ["defineMarkdown(rule)", "Adds a rule for nodes and marks. The first rule for a name wins."],
  ["container(name)", "A markdown-it plugin reading `:::name{attrs}` as `container_<name>_open` and `_close` tokens."],
  ["leafContainer(name, { caption? })", "The same for a block whose content is a caption, or none."],
  ["htmlElement(name, match, { atom? })", "Reads inline HTML elements as tokens."],
  [
    "writeContainer(state, node, name, attrs, body?)",
    "Writes a container on the state, its fence longer than any inside it: a container named by a rule's `containers`, or a run of colons in its text.",
  ],
];

export const markdownRule: [string, string][] = [
  ["nodes, marks", "How each is written: prosemirror-markdown's `(state, node, parent, index)` and `{ open, close }`."],
  ["tokens", "How each markdown-it token is read: prosemirror-markdown's `ParseSpec`."],
  ["plugins", "markdown-it plugins the tokens need. A core rule reads the schema from `state.env.schema`."],
  ["escape", "Characters to escape in text so they aren't read back as syntax."],
  ["containers", "The nodes the rule writes as containers, by name: `true`, or a test of the node. `writeContainer` makes an outer fence longer than these."],
  ["frontMatter", "`write(doc)` returns keys for the front matter; `read(doc, data)` applies them."],
];

// Modes

export const modes: string[][] = [
  ["`edit`", "Change the document. The default."],
  ["`suggest`", "Change it as suggestions, with `defineSuggestions` from `@editor-components/review`; someone editing accepts or rejects them."],
  ["`comment`", "Select text and comment on it. The document doesn't change."],
  ["`view`", "Read, select and copy, open links and fold toggles. The document doesn't change."],
];

export const modeApi: string[][] = [
  ["`defineMode(mode)`", "The mode, in a compartment. `Editor.Root` adds it from its `mode` prop."],
  ["`setMode(state, mode)`", "The state in another mode."],
  ["`modeOf(state)`, `isEditable(state)`", "The mode, and whether the person can change the document in it."],
  ["`allowDocChange(tr)`", "Lets the app's own change through in any mode."],
  ["`filterDispatch(state, tr)`", "What a view dispatches in place of `tr`, through `facets.dispatchFilters`."],
  ["`useMode()`, `useEditable()`", "The same, in React."],
  ["`ModeLabels`", "Each mode's `aria-description`: a context taking any of the modes' words, English for the rest."],
  ["`defineSuggestions({ generateId? })`", "Records edits in the suggest mode as suggestions."],
  ["`proposeEdit(command)`", "Runs a command with its edit recorded as a suggestion, in any mode: an agent's edit."],
  ["`changesOf(state)`, `currentChangeOf(state)`", "The changes, suggestions and a review's alike, `{ id, kind, from, to, source }`; the one moved to."],
  ["`acceptChange(id)`, `rejectChange(id)`, `selectChange(id)`", "Commands on one change, from either source."],
  ["`goToChange(direction)`", "Selects the next (`1`) or previous (`-1`) change from the current one or the cursor, wrapping around."],
  ["`acceptAllChanges`, `rejectAllChanges`", "Every change at once, suggestions and a review's alike."],
];

export const stateReaders: string[][] = [
  ["`<thing>Of(state)`", "A plugin's state, or a value worked out from the state", "`findOf`, `headingsOf`, `pageAttrsOf`, `characterCountOf`"],
  ["`is<Thing>(state)`", "Yes or no", "`isEditable`, `isActive`, `isBlockSelection`"],
  ["`<thing>At(state, pos)`", "The same, at a position", "`blockIdAt`, `commentsAt`"],
];

export const popoverFields: string[][] = [
  ["`open`", "Whether it shows."],
  ["`anchor`", "What to position against, or `null`. Pass it to the positioner as it is."],
  ["`popupProps`", "Spread on the popover's popup."],
  ["`partProps`", "Spread on any other popup it opens, such as a submenu."],
  ["`close()`", "Closes a popover that the editor opened."],
];

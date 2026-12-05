// The docs' tables, shared by the page and its Markdown (plugins/markdown-docs.ts).

export const shortcuts: string[][] = [
  ["Heading", "`#`–`######` then space"],
  ["Lists", "`-`, `1.` then space; Tab and Shift+Tab nest"],
  ["To-do", "`[]` then space; ⌘Enter toggles"],
  ["Toggle list", "`>` then space; ⌘Enter folds"],
  ["Quote", '`"` then space'],
  ["Code block", "` ``` `; Tab indents selected lines"],
  ["Divider", "`---`"],
  ["Bold, italic, underline, strike, code", "⌘B, ⌘I, ⌘U, ⌘⇧S, ⌘E; `**`, `*` or `_`, `~~`, `` ` ``"],
  ["Link", "A URL pasted over a selection links it; only http, https, mailto, tel and relative links are kept"],
  ["Trigger", "Tracks a menu opened by a character such as `/` or `@`"],
];

export const math: string[][] = [
  ["`$$x^2$$`", "Inline equation"],
  ["`$$` and a space on an empty line", "Block equation, open for editing"],
  ["⌘⇧E", "The selected text as an inline equation"],
  ["Click, Enter on a selected equation, or an arrow key onto an inline one", "Opens it, with its TeX selected"],
];

export const entryPoints: string[][] = [
  [
    "@editor-components/react",
    "`Editor.Root`, `Editor.Content`, `Toolbar.*`, `SuggestionMenu.*`, `LinkPopover.*`, `useBubbleMenu`, `useSuggestionMenu`, `useLinkPopover`, `useEditorState`, `useEditorView`, `useCommand`, `useExtension`, `rangeAnchor`, `lineAnchor`, `shallowEqual`",
  ],
  ["@editor-components/react/tokens.css", "Design tokens (`--editor-*`), light and dark"],
  ["@editor-components/react/content.css", "Typography for the document, at zero specificity"],
  ["@editor-components/react/theme.css", "Tailwind v4 utilities for the tokens"],
  ["@editor-components/react/shadcn.css", "The tokens from a shadcn/ui theme"],
];

export const extensionParts: [string, string][] = [
  ["defineNodes, defineMarks", "Node and mark specs, merged into one schema."],
  ["defineNodeAttr", "An attribute added to nodes another extension defines."],
  ["definePlugin", "A ProseMirror plugin, or a function of the schema that returns plugins."],
  ["defineKeymap", "Key bindings; higher priorities run first."],
  ["defineInputRule", "Input rules, such as Markdown shortcuts."],
  ["defineNodeView", "A node view for a node type."],
];

export const extensionPoints: [string, string][] = [
  ["defineFacet<Input, Output>({ combine, enables })", "An extension point of your own: `facet.of(value)` and `facet.derive(state => value)` add to it."],
  ["facetValue(state, facet)", "A facet's inputs, combined, in a state."],
  ["defineCommand(name, { keys, fallback })", "A ProseMirror `Command` whose handlers extensions add with `command.handler(fn)`; they run by priority."],
  ["enter, deleteBackward, deleteForward, indent, outdent", "Enter, Backspace, Delete, Tab and Shift+Tab, as named commands."],
];

export const helpers: [string, string][] = [
  ["union(...extensions)", "One extension from several."],
  ["withPriority(extension, Priority.high), prec.high(extension)", "Orders an extension's keys and plugins before or after others."],
  ["resolve(extension)", "ProseMirror's `{ schema, plugins }`."],
  ["createState(extension, { content })", "An `EditorState`, from HTML or JSON content."],
  ["isActive(state, name, attrs?)", "Whether a mark or node is active at the selection."],
  ["sequence(...commands)", "Several commands as one transaction."],
  ["setContent, getHTML, getText, parseContent", "Reading and writing the document."],
];

export const parts: [string, string][] = [
  ["Editor.Root", "Holds the state. `extension` and `defaultContent` are read on mount; `onDocChange` reports each new document."],
  ["Editor.Content", "The editable text. Takes `className` and ARIA props, such as `aria-label`."],
  ["useLinkPopover()", "The link at the cursor: `open`, `mode` (view or edit, from ⌘K), the href, and submit, remove and close, for a popover of your own."],
  [
    "Toolbar.Root, .Group, .Button, .Mark, .Block, .Separator",
    "React Aria's toolbar: the arrows move between buttons and Tab leaves. A pressed button has `aria-pressed` and `data-active`; one whose command doesn't apply is `aria-disabled`, and still reachable.",
  ],
  [
    "useBubbleMenu()",
    "Whether a toolbar over the selected text should show, and its `anchor` (or `endAnchor`, where the selection ends), for a popover of your own. Alt+F10 in the text moves focus into it; Escape there returns it.",
  ],
  [
    "SuggestionMenu.Root, .List, .Group, .GroupLabel, .Item, .Separator, .Empty",
    "React Aria's listbox with virtual focus, opened by a trigger character. Focus stays in the text, which gets `aria-expanded`, `aria-controls` and `aria-activedescendant`. The highlighted item has `data-highlighted`.",
  ],
];

export const hooks: [string, string][] = [
  ["useEditorState(select, equal?)", "A value derived from the state; re-renders only when it changes."],
  ["useEditorView()", "ProseMirror's `EditorView`, or null before it mounts."],
  ["useCommand()", "Runs a command on the view and returns focus to the text."],
  ["useExtension(extension)", "Adds plugins and keys while the component is mounted."],
  ["defineNodeComponent(name, Component)", "Draws a node type with a React component."],
  ["defineMarkComponent(name, Component)", "Draws a mark type with a React component."],
];

export const registry: [string, string][] = [
  ["page-editor", "A page: the text, a `/` menu, a toolbar over the selection, tables and equations."],
  ["message-composer", "A message box: Enter sends, Shift+Enter breaks the line, with `@` and `/` menus."],
  ["slash-menu", "The `/` menu of blocks. Offers only the blocks the editor's schema has."],
  ["mention-menu", "The `@` menu of people. Picking someone inserts a mention of them, or writes `@Name` in an editor without `defineMentions()`."],
  [
    "formatting-toolbar",
    "Mark buttons as a row, or Notion's toolbar over the selection (`BubbleToolbar`): turn into, marks, link, quote, code block, lists, your actions. Alt+F10 moves into it, Escape back.",
  ],
  ["math-editor", "A popover for an equation's TeX, previewed in place as you type."],
  ["link-popover", "The link at the cursor: open, copy, edit or remove it. ⌘K edits."],
];

export const tokens: string[][] = [
  ["--editor-font, --editor-font-size, --editor-line-height", "The text"],
  ["--editor-foreground, --editor-muted, --editor-accent, --editor-link", "Colors of the text"],
  ["--editor-h1-size, --editor-heading-weight, --editor-block-gap", "Headings and spacing between blocks"],
  ["--editor-code-background, --editor-code-foreground", "Inline code and code blocks"],
  ["--editor-menu-*", "Menus: background, border, radius, shadow, highlight, width, icon size, and whether items show descriptions, shortcuts and separators"],
  ["--editor-toolbar-*", "Toolbar buttons: size, radius, hover and active colors"],
  ["--editor-composer-*", "The message box: background, border, radius, padding"],
  ["--editor-send-*", "The send button, enabled and disabled"],
  ["--editor-mention-background, --editor-mention-foreground, --editor-mention-radius, --editor-mention-padding", "Mentions in the text"],
  ["--editor-avatar-*, --editor-mention-weight", "People in the mention menu"],
];

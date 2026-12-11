---
"@editor-components/react": minor
---

Breaking: the React package is reshaped since `1.0.0-alpha.0`.

- `Editor.Root`, `Editor.Content` and `Editor.Provider` are the parts (`EditorRoot`, `EditorContent` and their props types are gone). `Editor.Provider` gives the hooks to a view you own, such as a composer's. `Editor.Root` takes `mode` (in place of `editable`) and `schema`.
- Removed: `BubbleMenu`, `Toolbar`, `SuggestionMenu`, `useSuggestionMenu` and `useFloatingAt`. Their replacements are `@editor-components/toolbar` and `@editor-components/autocomplete`, and anchors (`elementAnchor`, `lineAnchor`, `rangeAnchor`, `VirtualAnchor`) that any popover library can position against.
- Node and mark views as components: `defineNodeComponents({ name: Component })`, `defineMarkComponents`, and `useNodeProps()` inside a view.
- Hooks: `useKeymap(keys, { priority })`, `useCompartment`, `useEditable`, `useMode`, alongside `useCommand`, `useEditorState`, `useEditorView` and `useExtension`. `scrollerOf(element)` gives what scrolls the text, and `PortalContainerProvider` where popovers go.
- CSS: `tokens.css`, `theme.css` (Tailwind utilities), `shadcn.css` and `content.css`, with a token for each spacing, color and size the content draws. Each token falls back where it is used, so a style that sets a token on its own element reaches everything that follows it. New tokens cover collaboration cursors, find, embeds, attachments, menus, lists, code, callouts, headings h1 to h6 and the selection.
- Styles measured against Notion, Linear, Slack, Claude and ChatGPT: `@editor-components/react/styles/<name>.css`, each under its `.style-<name>` class.
- `@editor-components/react/tokens.stylex`: the tokens as StyleX variables, built to `dist/tokens.stylex.js` for the app's StyleX compiler.
- The shadcn registry is served from the docs site (`https://editor-components.brianhung.me/r/<item>.json`) and no longer ships in this package.
- Registry: `message-composer`'s `MessageComposer` is a part inside an editor whose extension has `defineComposer()` and `defineMessage()` (`Editor.Root`, or `Editor.Provider` for a view you own), not an editor of its own; it takes no `extension` or `defaultContent`. `comment-composer`'s `CommentComposer` is an editor and the box, and takes `extension` and `defaultContent`.

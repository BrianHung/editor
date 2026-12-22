# @editor-components/react

Unstyled, composable rich-text editor for React, on ProseMirror.

The editor's root and content, and the hooks the other React packages build on, over ProseMirror's own state and view, built on [react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror).

## Installation

```bash
npm install @editor-components/react @editor-components/core @editor-components/extensions @editor-components/code-block
```

`prosemirror-model`, `prosemirror-state` and `prosemirror-view` are peer dependencies.

## Usage

```tsx
"use client";

import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";

const extension = basicSetup();

export default function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hello</p>">
      <Editor.Content />
    </Editor.Root>
  );
}
```

`mode` says what the person may do: `"edit"` (the default), `"suggest"`, `"comment"` or `"view"` (see [Modes](../core/README.md#modes)). It can change while the editor runs. `useMode()` reads it, and `useEditable()` says whether the person can change the document (in `"edit"` or `"suggest"`), for a part that hides or disables what would edit. `Editor.Content` gives each mode an `aria-description`, a phrase ("Viewing only").

`usePhrase()` returns `say(english, ...args)`, which says a phrase as the editor's `phrases` facet translates it (see core's [Phrases](../core/README.md#phrases)): every part in the packages names itself with it, so one translation reaches node views, plugin views and React parts alike. Outside an editor it says the English. `useTextDirection()` is the editor's direction, read from its DOM, for a part placed beside the text or a popup portalled out of it (`dir={useTextDirection()}`).

For a view you own (a composer's or a field's, mounted by your own code), `<Editor.Provider view={view} state={state}>` gives the hooks and parts under it that view: render it with `view.state` after every `updateState`, which is newer than the state you passed it when a plugin view dispatched as the view updated. Its plugins are yours to make, so `useExtension` and `useCompartment` aren't available under it, and its mode is your state's (`mode`, `setMode`).

`extension`, `schema` and `defaultContent` are read on mount. `schema` is a schema to use rather than one made from the extension (`createState`'s `schema`): give a CRDT binding's schema, and its document as `defaultContent` is used as it is. HTML content needs a DOM to parse, so a server renders the editor empty and the browser fills it in as it hydrates; to render the content on the server too, pass it as JSON (`doc.toJSON()`). `useEditorState(select, equal?)` re-renders a component only when its selected value changes. `useCommand()` runs a ProseMirror command on the view and returns focus to the text, as a button does. `useCommandEffect(make, deps)` runs one as `useEffect` runs a function: after React commits, again when `deps` change, and without taking focus, for state that follows a prop (`useCommandEffect(() => setPeople(people), [people])`). `make` is memoised on `deps` as `useMemo`'s factory is, and a null command runs nothing; Biome's exhaustive-deps rule checks its deps when configured with it as a hook (this repo's `biome.jsonc` shows how); a dispatch from a layout effect would flush React in the middle of its commit. `useExtension(extension)` adds plugins and keys while a component is mounted; when two components add the same extension, it stays until both have unmounted. `useKeymap(keys, { prec })` is the same for keys: `useKeymap({ "Mod-m": openModelPicker })` binds them while the component is mounted, each running the latest render's command, at `Prec.default` unless given another; `null` unbinds a key below it. `useEffectListener(effect, fn)` runs `fn` for each effect of that kind a transaction carries (an event, such as `bubbleMenu.focusRequested`), with the latest render's closure, while the component is mounted; it adds no extension, so it works under `Editor.Provider` too. `useFocusChange(fn)` calls `fn(focused, event)` as the text gains and loses focus, and once with `view.hasFocus()` for a new view.

`<Editor.Static extension={extension} content={doc}>` draws a document with the extension's node views and styles and no `EditorView`, in react-prosemirror's static mode: on a server, or one for each message in a long list (`@editor-components/message` is built on it). Under it `useEditable()` is false, `useMode()` is `"view"`, `useEditorView()` is null and `Editor.Content` is `contenteditable="false"` with no textbox role. A new `content` is drawn as its difference from the last, so blocks that didn't change keep their elements.

`nodeComponents.of({ image: ImageView })`, core's facet, draws node types with React components, through react-prosemirror (`markComponents.of` marks). A component passes its `ref` to its outer element and `nodeProps.contentDOMRef` to the element holding `children`; a part inside it (a caption, a toolbar) reads the same `nodeProps` with `useNodeProps()` rather than taking them as a prop.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/react` | `Editor.Root`, `Editor.Content`, `Editor.Provider`, `Editor.Static`, `useEditorState`, `useEditorView`, `useMode`, `useEditable`, `useCommand`, `useCommandEffect`, `useCompartment`, `useExtension`, `useKeymap`, `useEffectListener`, `useFocusChange`, `useNodeProps`, `rangeAnchor`, `lineAnchor`, `elementAnchor`, `rectOf`, `useCopy`, `keepFocus`, `defaultAction`, `fieldKeyDown`, `FieldKeyEvent`, `useMergedRef`, `SetRef`, `useLatest`, `useIsomorphicLayoutEffect`, `CloseOptions`, `PortalContainerProvider`, `usePortalContainer`, `usePhrase`, `Say`, `useTextDirection`, `shallowEqual`, `NodeProps`, `PortalContainerProviderProps`, `UseCopy`, `UseCopyOptions`, `UseKeymapOptions`, `VirtualAnchor`, `DocRange` |
| `/tokens.css` | Design tokens (`--editor-*`), light and dark |
| `/tokens` | The token manifest: every public `--editor-*` token in groups (`tokenGroups`, each a `heading` and its tokens), each a `TokenSpec` with its doc, its default or, unset, the token read in its place (`fallback`); `editorTokens`, `isEditorToken` and the `EditorToken` type |
| `/base.css` | The text: paragraphs, headings, lists, quotes, code, dividers, links, tables (prosemirror-tables' nodes) and the selection, at zero specificity |
| `/content.css` | `base.css` and every package's `styles.css` in one file |
| `/theme.css` | Tailwind v4 utilities for the tokens |
| `/styles/notion.css`, `/styles/linear.css`, `/styles/slack.css`, `/styles/claude.css`, `/styles/chatgpt.css` | A style measured from each app, under `.style-<name>` |
| `/tokens.stylex` | The tokens as StyleX variables |

`Editor.Content` renders no styles; it is a `role="textbox"` with `aria-multiline`. `Editor.Root` dispatches each transaction through `filterDispatch`, so an extension's dispatch filter (suggestions) applies, and one that returns `null` drops it. The state lives in a store outside React, set where a transaction is applied and never while rendering; the Root, the parts and the node views read it with `useSyncExternalStore`, so a render reads one state throughout (`Editor.Provider` sets its store from your `state` once the render that brings it commits). A transaction made from the state the view last drew (a plugin view dispatching before React has drawn the one before) is rebased with core's `rebaseTransaction`, as prosemirror-collab rebases a peer's steps: each step is mapped over what was applied since, and one whose text is gone is left out. Its selection, stored marks and effects move with it (an effect with a position needs `Effect.define({ map })`), and so does its meta. One that can't be rebased is dropped, with a warning in development: one carrying a plugin's own meta, which is that plugin's state for the older document (prosemirror-history's undo carries the history it leaves), or one made from a state older than the view's. What the Root applies is recorded for `transactionListener` where it is applied.

Nothing here floats or positions itself. `rangeAnchor(view, { from, to })`, `lineAnchor(view, pos)` and `rectOf(view, { from, to })` give a box in the text, and `elementAnchor` an element found again each time it is measured, for a popover of your own: Base UI's `Popover` takes it as `anchor`, and so does any Floating UI reference. `<PortalContainerProvider container={element}>` and `usePortalContainer()` say where such a popover renders; `scrollerOf(element)` from `@editor-components/extensions/scroller` is the box it should stay inside. `useCopy({ duration? })` gives `copy(text)` and `copied`, true for a moment after, for a Copy button. `keepFocus(onMouseDown?)` is an `onMouseDown` for a button that leaves focus and the selection in the text. `defaultAction(handler, action)` runs the app's handler, then the part's `action` unless the handler called `preventDefault()`. `fieldKeyDown(onKeyDown, own)` is the keydown handler of a field of your own beside the text (a link's, a search's): the app's handler first, then `own`, never for a key an IME composes, so its Enter that commits Japanese text is not the field's. `useMergedRef(own, passed)` is the ref of a part that keeps its element and passes it on to a forwarded ref (`SetRef`, either kind). `useLatest(value)` holds the value of the last committed render, for a key or a listener made once to read when it runs. `useIsomorphicLayoutEffect` is `useLayoutEffect` in a browser and `useEffect` on a server, where React 18 warns of a layout effect. A hook's `close(options?)` takes `CloseOptions`: `{ focus: false }` when a click went elsewhere, so the text doesn't take focus back.

The hooks in the other packages share one shape for a popover of your own:

- `open` says whether it shows; `anchor` is a `VirtualAnchor`, or null, to pass to the positioner as it is. It is a new object when what it stands for changes, and measures each time it is asked.
- `popupProps` go on the popover's popup, `partProps` on every popup it opens, and `<part>Props` on a part (`dragProps`, `handleProps`). Props that depend on an argument come from a function, `get<Part>Props(arg)`.
- A menu the hook keeps is `menuOpen` with `setMenuOpen(open)`, Base UI's `open` and `onOpenChange`. A popover the editor opens closes with `close()`.

`Editor.Root`'s `onStateChange(state, transactions)` is called after each dispatch it applies, with the transactions that made the state: the dispatched one first, then those plugins appended to it (a block's id, a trailing paragraph), as `EditorState.applyTransaction` returns them. Read `transactions.some((tr) => tr.docChanged)`, not the first alone. A dispatch a filter refused calls nothing.

The node and mark view props (`NodeViewComponentProps`, `MarkViewComponentProps`) and `Editor.Content`'s props are `@handlewithcare/react-prosemirror`'s, so a major of react-prosemirror that this package moves to is a major of this package (docs/releasing.md, "What a version promises").

## Related packages

| Package | Contents |
|---|---|
| `@editor-components/toolbar` | `Toolbar.*`, and `bubbleMenu` with `useBubbleMenu` for a toolbar over the selection |
| `@editor-components/link-popover` | `linkPopover` with `LinkPopover.*` and `useLinkPopover` for the link at the cursor, and `useLinkPreview` for a card on a link or mention |
| `@editor-components/block-handle` | `blockHandle` with `useBlockHandle`, for a handle beside each block |
| `@editor-components/autocomplete` | `Autocomplete.*` and `useAutocomplete`, for the `/`, `@` and `:` menus |

## Styling

Every part reads the tokens in `tokens.css`, CSS variables named `--editor-*`, with defaults for light and dark. Set a token on the editor or any ancestor to restyle what is inside it:

```css
.compact {
  --editor-font-size: 0.875rem;
  --editor-menu-radius: 4px;
  --editor-code-keyword: #7c3aed;
}
```

### Stylesheets

Import only what you use: `tokens.css`, `base.css` for the text, and the `styles.css` of each package you install that draws something. Packages that draw nothing (`core`, `markdown`, `find`, `toolbar` and others) ship none.

```css
@import "@editor-components/react/tokens.css";
@import "@editor-components/react/base.css";
@import "@editor-components/extensions/styles.css";
@import "@editor-components/mentions/styles.css";
@import "@editor-components/table/styles.css";
```

`autocomplete`, `block-selection`, `code-block`, `collaboration`, `columns`, `comments`, `embed` (with `media`'s), `extensions`, `math` (with its `katex.css`), `media`, `mentions`, `mermaid`, `page`, `review`, `table` and `toc` each ship `styles.css`. `content.css` is all of them in one file, for an app that uses most. Tables are prosemirror-tables' schema, so `base.css` draws their cells, borders, header cells and column resize handle: an app that uses prosemirror-tables directly needs no package for them. `@editor-components/table/styles.css` adds what its own behavior draws: the scroll area, a page's breakout, the sticky header row and a resize being previewed.

An editor whose text a style of yours draws whole, such as a message box styled like the app's messages, opts out of every one of these stylesheets with `<Editor.Content unstyled />` (or `Composer.Content`'s), even when the page imports them for its other editors. It renders `data-unstyled`, and every rule on the text leaves that out (`[data-slot="editor-content"]:not([data-unstyled])`). Tokens are values, not rules, so they still reach a part you draw with them; the parts beside the text (menus, toolbars) keep their styles.

Every rule is in a cascade layer under `editor-components`, so CSS of yours that isn't in a layer wins over it at any specificity, in any order. Each file declares the layers' order first, so they stack the same whichever you import first:

| Layer | What |
|---|---|
| `editor-components.tokens` | `tokens.css` |
| `editor-components.base` | `base.css` |
| `editor-components.<package>` | That package's `styles.css`: `editor-components.table`, `editor-components.media`, … |
| `editor-components.styles` | The styles below |

To restyle a part, write a rule for its `data-node` or `data-slot`; no `!important` or extra selectors needed:

```css
[data-slot="editor-content"] blockquote {
  border-inline-start-width: 2px;
}
```

A layer of your own wins over the editor's only if it comes after them: `@layer editor-components, app;`. With Tailwind, import the editor's CSS after `tailwindcss`, so its layers come after Tailwind's and its base styles stay above Tailwind's preflight. A `::selection` rule of yours that isn't in a layer wins over the editor's selection rules too (`--editor-selection-background`, and hiding the selection while a node is selected); put a page-wide one in a layer, such as Tailwind's `base`.

### Styles

The site's styles, each measured from the app it is named for, ship as stylesheets: tokens and rules under one class, so a style applies only inside an element with it. Import one with `tokens.css` and the content's stylesheets, and put its class on an ancestor of the editor and on the element its menus portal into (`PortalContainerProvider`):

```css
@import "@editor-components/react/tokens.css";
@import "@editor-components/react/base.css";
@import "@editor-components/extensions/styles.css";
@import "@editor-components/react/styles/notion.css";
```

```tsx fragment
<div className="style-notion">
  <Editor.Root extension={extension}>
    <Editor.Content />
  </Editor.Root>
</div>
```

A style is tokens like any other: set one inside it to change that part.

### Tailwind

Import `theme.css` after Tailwind and `tokens.css`. It adds a utility for each token:

```css
@import "tailwindcss";
@import "@editor-components/react/tokens.css";
@import "@editor-components/react/theme.css";
```

```tsx fragment
<Editor.Content className="font-editor text-editor-foreground" />
```

### StyleX

`@editor-components/react/tokens.stylex` defines the same variables, with the same defaults, through `stylex.defineVars`. Read a token by its name:

```tsx
import { Editor } from "@editor-components/react";
import * as stylex from "@stylexjs/stylex";
import { tokens } from "@editor-components/react/tokens.stylex";

const styles = stylex.create({
  content: {
    color: tokens["--editor-foreground"],
    fontFamily: tokens["--editor-font"],
  },
});

<Editor.Content {...stylex.props(styles.content)} />;
```

Override tokens with `stylex.createTheme(tokens, { ... })`. The file ships as `dist/tokens.stylex.js`, with its types: plain JavaScript whose `defineVars` call your StyleX compiler (its Babel plugin, or a bundler plugin over it) turns into CSS, as for any `*.stylex.js` file in `node_modules`. Let the compiler process `@editor-components/react` (Next.js: `transpilePackages`). `tokens.css` is not needed with it.

## Registry

Styled components are in a shadcn registry on the docs site, not in this package. Name it in `components.json`, `"registries": { "@editor": "https://editor-components.brianhung.me/r/{name}.json" }`, then `npx shadcn@latest add @editor/page-editor`. Each item names the package versions it was built for. The editors are `page-editor` and `message-composer`, with `comment-composer` composed from its parts. The menus are `slash-menu`, `mention-menu`, `emoji-menu`, `emoji-picker`, `color-menu` (with the colors it offers in `color-palette`), `code-language-menu` and `autocomplete-menu`, with `editor-menu` and `editor-tooltip` beneath them. The controls are `formatting-toolbar`, `block-handle`, `link-popover`, `find-bar`, `math-editor`, `media-controls` (with `image-controls`, `video-controls`, `file-block` and `embed-controls` on it), `table-controls`, `column-controls` and `diagram-viewer`. The cards are `link-preview` and `page-preview`, the outlines `table-of-contents` and `page-outline`, `editor-icons` has the icons, and `block-types` how the editor's block types look in the toolbar, the block menu and the slash menu (their icons and order); the block types themselves come from the extensions. The floating ones are built on [Base UI](https://base-ui.com); the toolbar's keyboard handling is React Aria's.

## License

MIT.

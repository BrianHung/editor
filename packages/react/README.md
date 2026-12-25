# @editor-components/react

The editor's root, its text, and the hooks the other React packages build on. It uses ProseMirror's own state and view, through [react-prosemirror](https://github.com/handlewithcarecollective/react-prosemirror).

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
    <Editor.Root extensions={extension} defaultContent="<p>Hello</p>">
      <Editor.Content />
    </Editor.Root>
  );
}
```

`mode` sets what people may do: `"edit"` (the default), `"suggest"`, `"comment"` or `"view"` (see [Modes](../core/README.md#modes)). It can change at any time. `useEditorState(modeOf)` reads it, and `useEditorState(mode.isEditable)` is true in `"edit"` and `"suggest"`. `Editor.Content` describes each mode with an `aria-description` phrase ("Viewing only").

`usePhrase()` returns `say(english, ...args)`, which translates a phrase through the editor's `phrases` facet (see core's [Phrases](../core/README.md#phrases)). Every part uses it. Outside an editor it returns the English. `useTextDirection()` returns the editor's text direction, for a part beside the text or a popup in a portal (`dir={useTextDirection()}`).

The hooks and parts read react-prosemirror's contexts, so they also work inside a `<ProseMirror>` of your own, whose state you keep. Make the state with `createState` and `ownedView()`, which adds react-prosemirror's `reactKeys()`. Give the view `viewComponentsOf(state)`, the components that draw the editor's nodes and marks, and dispatch with `useEditorDispatch(setState)`, which applies each transaction as `Editor.Root` does: its corrections and change listeners, what `useEffectListener` hears, and a compartment's plugins.

```tsx
import { basicSetup } from "@editor-components/basic";
import { createState } from "@editor-components/core";
import { ownedView, viewComponentsOf } from "@editor-components/react";
import { useEditorDispatch } from "@editor-components/react/utils";
import { ProseMirror, ProseMirrorDoc } from "@handlewithcare/react-prosemirror";
import { useState } from "react";

const extension = [basicSetup(), ownedView()];

export function OwnEditor() {
  const [state, setState] = useState(() => createState(extension));
  return (
    <ProseMirror state={state} dispatchTransaction={useEditorDispatch(setState)} {...viewComponentsOf(state)}>
      <ProseMirrorDoc />
    </ProseMirror>
  );
}
```

`useExtension` isn't available there; put the extension in your state. `useExtension(extension, { compartment })` swaps the compartment with a transaction, and swaps it in again when you set a new state.

`extensions`, `schema` and `defaultContent` are read on mount. `extensions` is an extension or an array of them, so it can be written in place: `extensions={[basicSetup(), table()]}`. `schema` replaces the schema made from the extensions, such as a CRDT binding's; its document as `defaultContent` is used as is. A server renders HTML content empty until hydration; pass JSON (`doc.toJSON()`) to render it on the server.

### Hooks

- `useEditorState(read, equal?)` re-renders a component only when the value it reads changes: `useEditorState(mode.isEditable)`, `useEditorState(find.of)`. It is react-prosemirror's `useEditorStateSelector`, which keeps every part of one render on one state, plus `equal`, the reader's own (`Reader<T>`) unless given: a new value equal to the last keeps the last one's identity.
- `useCommandState(item)` gives one menu item (`bold.item`, `markItem(…)`) or command its state, `{ shown, enabled, active }`, with `run` and `buttonProps` for a button of your own: `aria-pressed`, `aria-disabled`, `aria-keyshortcuts`, `data-active`, `data-disabled`, and a press that keeps focus in the text. The button re-renders only when its own state flips. `useMenuItems(items)` does the same for a list, for a toolbar or menu you draw.
- `useCommand()` runs a command and returns focus to the text.
- A command that follows a prop runs in react-prosemirror's `useEditorEffect`, after commit and when `deps` change, without taking focus: `useEditorEffect((view) => void setPeople(people)(view.state, view.dispatch), [people])`.
- `useExtension(extension, { compartment? })` adds plugins and keys while a component is mounted. An extension added by two components stays until both unmount. With a compartment, it holds that compartment instead, and gives back what it held on unmount.
- `usePopup(popup)` reads a popup a feature opens at a node (`codeBlock.languageMenu`, `dateMentions.picker`, `math.editor`, `mediaBlock.picker`): `{ open, target, anchor, close, popupProps, partProps }`.
- `useKeymap(keys, { prec })` binds keys while mounted, at `Prec.default` unless set: `useKeymap({ "Mod-m": openModelPicker })`. `null` unbinds a key below it.
- `useEffectListener(effect, fn)` runs `fn` for each effect of that kind, such as `bubbleMenu.focusRequested`, while mounted. It works inside your own `<ProseMirror>` too.
- `useFocusChange(fn)` calls `fn(focused, event)` when the text gains or loses focus, and once with `view.hasFocus()` for a new view.

`<Editor.Static extensions={extension} content={doc}>` renders a document with the extension's node views but no `EditorView`, for a server or a long list of messages. Under it, the mode is `"view"` (`mode.isEditable` is false), `useEditorView()` is null, and `Editor.Content` is `contenteditable="false"` with no textbox role. Unchanged blocks keep their elements when `content` changes.

`nodeComponents.of({ image: ImageView })`, a core facet, renders node types as React components through react-prosemirror; `markComponents.of` does the same for marks. A component passes its `ref` to its outer element and `nodeProps.contentDOMRef` to the element holding `children`. A part inside it, such as a caption, reads the same props with `useNodeView()`, with `attrs(name?)` and `part(slot)` for the props a look gives it and its parts.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/react` | `Editor.Root`, `Editor.Content`, `Editor.Static`, `UseExtensionOptions`, `UseKeymapOptions`, `useCommand`, `useEditorState`, `useEditorView`, `useEffectListener`, `useExtension`, `useFocusChange`, `useKeymap`, `UsePopup`, `usePopup`, `CommandButtonProps`, `CommandState`, `MenuItemWithState`, `useCommandState`, `useMenuItems`, `ownedView`, `ViewComponents`, `viewComponentsOf`, `NodeProps`, `NodeView`, `useNodeView`, `DocRange`, `elementAnchor`, `lineAnchor`, `rangeAnchor`, `rectOf`, `VirtualAnchor`, `CloseOptions`, `keepFocus`, `PreventableEvent`, `preventEditorHandler`, `ariaKeyShortcuts`, `FieldKeyEvent`, `fieldKeyDown`, `isComposingKey`, `PortalContainerProvider`, `PortalContainerProviderProps`, `Phrase`, `usePhrase`, `joinProps`, `withStyle`, `PartDataAttributes`, `PartProps`, `PartState`, `RenderProp` |
| `@editor-components/react/utils` | `defaultAction`, `SetRef`, `shallowEqual`, `useIsomorphicLayoutEffect`, `useLatest`, `useMergedRef`, `mergePartProps`, `slotAttribute`, `stateAttributes`, `usePart`, `UsePartParameters`, `preventable`, `skipsEditorHandler`, `ValueStore`, `useStoreSlice`, `useValueStore`, `UseCopy`, `UseCopyOptions`, `useCopy`, `useTextDirection`, `usePortalContainer`, `useEditorDispatch` |
| `/tokens.css` | The editor's own variables (`--editor-*`): the text's size, the room between blocks, a page's widths, the selection's tint; colors are shadcn's variables |
| `/tokens` | The token manifest: every public `--editor-*` token in groups (`tokenGroups`, each a `heading` and its tokens), each a `TokenSpec` with its doc, its default or, unset, the token read in its place (`fallback`); `editorTokens`, `isEditorToken` and the `EditorToken` type |
| `/theme.css` | Tailwind v4: the editor's variables as theme values (`bg-editor-selection`, `text-editor`), its fades and focus ring |
| `/tokens.stylex` | The tokens as StyleX variables |

## Rendering and dispatch

`Editor.Content` sets only the inline styles editing needs (`white-space`, `overflow-wrap`) and no class. It is a `role="textbox"` with `aria-multiline`.

`Editor.Root` applies each transaction as the editor records it (`correctTransaction`): in the suggest mode as suggestions, with its corrections appended. A plugin's `filterTransaction` that refuses it leaves the state as it was. The state lives in a store outside React, read with `useSyncExternalStore`, so one render sees one state.

A transaction made from a state React hasn't drawn yet is rebased with core's `rebaseTransaction`. Steps whose text is gone are dropped; an effect with a position needs `StateEffect.define({ map })`. A transaction that can't be rebased, such as one carrying a plugin's own meta or one older than the view's state, is dropped with a warning in development.

`Editor.Root`'s `onStateChange(state, transactions)` runs after each dispatch it applies. `transactions` lists the dispatched one first, then those plugins appended. Check `transactions.some((tr) => tr.docChanged)`, not only the first.

### Popovers and helpers

Nothing here positions itself. For a popover of your own:

- `rangeAnchor(view, { from, to })`, `lineAnchor(view, pos)` and `rectOf(view, { from, to })` return a box in the text. `elementAnchor` finds its element again at each measurement. Pass any of them as a Base UI or Floating UI `anchor`.
- `<PortalContainerProvider container={element}>` and `usePortalContainer()` set where the popover renders.
- A hook's `close({ focus: false })` closes without returning focus to the text.

Other helpers:

- `useCopy({ duration? })` returns `copy(text)` and a brief `copied` flag.
- `keepFocus(onMouseDown?)` is an `onMouseDown` for a button that leaves focus and the selection in the text.
- `fieldKeyDown(onKeyDown, own)` is the keydown handler for a field beside the text. It runs your handler, then `own`, and skips keys an IME is composing.

From `@editor-components/react/utils`, React helpers that know nothing of editors, for parts of your own:

- `usePart({ render, ref, state, defaultTagName, props, base })` draws a part: `className` and `style` may be functions of `state`, `render` draws it as another element, and the state is written as `data-*` attributes (`""` while a flag is on). `base` goes under the app's props: the style the part needs, and its `nodeAttributes`.
- `slotAttribute` starts a part's `…DataAttributes`, the list of what it writes that the docs show: `{ ...slotAttribute, open: "data-open" } as const satisfies PartDataAttributes<RootState>` fails to compile while a key of the state is missing.
- `mergePartProps(own, given)` joins classes, puts the given style over the part's, and runs the given handler first; the part's handler is skipped when yours calls `event.preventEditorHandler()` or prevents the default.
- `defaultAction(handler, action)` runs your handler, then the part's `action` unless your handler skipped it the same way.
- `preventable(event)` gives an event `preventEditorHandler()` before your handler sees it, and `skipsEditorHandler(event)` says whether the handler called it, for a part that runs its own handler after yours.
- `useMergedRef(own, passed)` keeps a part's element and passes it to a forwarded ref (`SetRef`, either kind).
- `useLatest(value)` holds the last committed render's value, for a key or listener created once.
- `useValueStore(value)` gives a Root's value to its parts as a store that stays the same object, and `useStoreSlice(store, select, equal)` reads a part's slice of it: a part whose slice is equal doesn't draw again.
- `useIsomorphicLayoutEffect` is `useLayoutEffect` in a browser and `useEffect` on a server.
- `shallowEqual(a, b)` compares two objects' own fields, for `useEditorState`'s `equal`.

The hooks in the other packages share one shape for a popover of your own:

- `open` says whether it shows. `anchor` is a `VirtualAnchor` or null, to pass to the positioner unchanged.
- `popupProps` go on the popover's popup, `partProps` on every popup it opens, and `<part>Props` on a part (`dragProps`, `handleProps`). Props that depend on an argument come from `get<Part>Props(arg)`.
- A menu the hook keeps is `menuOpen` with `setMenuOpen(open)`, Base UI's `open` and `onOpenChange`. A popover the editor opens closes with `close()`.

The node and mark view props (`NodeViewComponentProps`, `MarkViewComponentProps`) and `Editor.Content`'s props come from `@handlewithcare/react-prosemirror`. A major version of react-prosemirror is a major version of this package.

## Related packages

| Package | Contents |
|---|---|
| `@editor-components/toolbar` | `Toolbar.*`, and `bubbleMenu` with `useBubbleMenu` for a toolbar over the selection |
| `@editor-components/link-popover` | `linkPopover` with `LinkPopover.*` and `useLinkPopover` for the link at the cursor, and `useLinkPreview` for a card on a link or mention |
| `@editor-components/block-handle` | `blockHandle` with `useBlockHandle`, for a handle beside each block |
| `@editor-components/autocomplete` | `Autocomplete.*` and `useAutocomplete`, for the `/`, `@` and `:` menus |

## Styling

The packages ship no CSS. What editing needs, such as how text wraps and what a fold hides, the editor sets on its elements itself, so an editor with no stylesheet works. Everything else is yours, through three things:

- **Classes on the parts.** Every part takes `className` and `style`, as a value or a function of its state, and a `render` prop. Its state is also on the element as `data-*` attributes (`data-open`, `data-active`).
- **Classes on the text.** `nodeAttributes` and `markAttributes` (from `@editor-components/core`) give each node and mark's element attributes by name, fixed or read from the node. A node view's own parts are named by their `data-slot`. They are the view's only: the document's HTML and what is copied leave them out.
- **Tokens.** `tokens.css` sets the editor's few variables (`--editor-font-size`, `--editor-block-gap`, `--editor-selected`) on `:where(:root)`, reading shadcn/ui's for colors. It is optional.

The registry's components style everything with Tailwind classes through these; `components/editor-text.ts` holds the text's. Each look is a registry style with its own copies of those files.

### Tailwind

```ts
import { markAttributes, nodeAttributes } from "@editor-components/core";

export const editorText = [
  nodeAttributes.of({
    heading: (node) => ({ class: node.attrs.level === 1 ? "text-3xl font-bold mt-8" : "text-xl font-semibold mt-6" }),
    blockquote: { class: "border-s-2 ps-4 text-muted-foreground" },
    "code-header": { class: "flex items-center gap-1 px-2 text-xs" },
  }),
  markAttributes.of({ link: { class: "text-primary underline underline-offset-4" } }),
];
```

```tsx fragment
<Toolbar.Mark mark="strong" className={(state) => (state.active ? "bg-accent" : "")} />
```

### CSS and CSS Modules

```ts fragment
import { nodeAttributes } from "@editor-components/core";
import styles from "./editor.module.css";

nodeAttributes.of({ paragraph: { class: styles.paragraph }, heading: { class: styles.heading } });
```

Plain CSS can select the same elements by their `data-node` and `data-slot` attributes, or by the parts' state: `[data-slot="toolbar-button"][data-active]`.

### StyleX

`stylex.attrs` returns `class` and `style` as attributes, which is the shape `nodeAttributes` takes; parts take `stylex.props`:

```tsx
import { nodeAttributes } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import * as stylex from "@stylexjs/stylex";
import { tokens } from "@editor-components/react/tokens.stylex";

const styles = stylex.create({
  heading: { fontSize: "1.5rem", marginBlock: tokens["--editor-block-gap"] },
  content: { fontSize: tokens["--editor-font-size"] },
});

nodeAttributes.of({ heading: stylex.attrs(styles.heading) });

<Editor.Content {...stylex.props(styles.content)} />;
```

`@editor-components/react/tokens.stylex` defines the tokens through `stylex.defineVars`, in place of `tokens.css`. Let your StyleX compiler process `@editor-components/react` (in Next.js, `transpilePackages`).

## Registry

Styled components are in a shadcn registry on the docs site. Add it to `components.json` as `"registries": { "@editor": "https://editor-components.brianhung.me/r/{name}.json" }`, then run `npx shadcn@latest add @editor/page-editor`. Each component names the package versions it was built for.

- Editors: `page-editor` and `message-composer`, and `comment-composer` built from its parts.
- Menus: `slash-menu`, `mention-menu`, `emoji-menu`, `emoji-picker`, `color-menu` (its colors in `color-palette`), `code-language-menu` and `autocomplete-menu`, built on `editor-menu` and `editor-tooltip`.
- Controls: `formatting-toolbar`, `block-handle`, `link-popover`, `find-bar`, `math-editor`, `media-controls` (with `image-controls`, `video-controls`, `file-block` and `embed-controls`), `table-controls`, `column-controls` and `diagram-viewer`.
- Cards: `link-preview` and `page-preview`. Outlines: `table-of-contents` and `page-outline`.
- `editor-icons` holds the icons. `block-types` sets the block types' icons and order in the toolbar, block menu and slash menu; the extensions provide the block types.

The floating components use [Base UI](https://base-ui.com). The toolbar's keyboard handling uses React Aria.

## License

MIT.

# @editor-components/code-block

Code blocks for `@editor-components/core`, with a language, indenting, and a header with a language menu and Copy for React.

## Installation

```bash
npm i @editor-components/code-block
```

`defineBasicExtension()` from `@editor-components/extensions` already includes `defineCodeBlock()`.

## Usage

```ts
import { union } from "@editor-components/core";
import { defineDoc, defineParagraph, defineText } from "@editor-components/extensions";
import { defineCodeBlock } from "@editor-components/code-block";

const extension = union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock({ defaultLanguage: () => "typescript" }));
```

| Key | Action |
|---|---|
| ```` ``` ```` | Code block, in `defaultLanguage` |
| Tab, Shift+Tab | Indent or outdent the lines the selection touches |
| Enter | New line at the current line's indent |
| Backspace at the start | Turn the block into a paragraph, keeping its lines |
| ⌘Enter | Leave the block |
| ⌘⌥C | Make the block code |

Code copied from VS Code pastes as a block in its language. HTML from GitHub, GitLab and syntax highlighters (`language-*`, `lang-*`) keeps its language. Languages are stored lower case with common aliases resolved (`ts` is `typescript`).

Commands: `setCodeBlock`, `setCodeLanguage`, `indentCode`, `outdentCode`, `newlineKeepingIndent`, `codeBlockToParagraph`. `CODE_LANGUAGES`, `languageLabel` and `normalizeLanguage` describe the languages. The node is `code_block`, with `attrs.language`.

## Header and language menu

```tsx
import { CodeLanguageMenu, defineCodeBlockView } from "@editor-components/code-block/react";

const extension = union(defineBasicExtension(), defineCodeBlockView());

<Editor.Root extension={extension}>
  <Editor.Content />
  <CodeLanguageMenu.Root>
    <CodeLanguageMenu.Input placeholder="Search for a language…" />
    <CodeLanguageMenu.List>{(language) => language.label}</CodeLanguageMenu.List>
    <CodeLanguageMenu.Empty>No languages</CodeLanguageMenu.Empty>
  </CodeLanguageMenu.Root>
</Editor.Root>
```

Each block gets a header (`[data-slot=code-header]`) with its language, which opens the menu, and Copy. `content.css` styles it from the `--editor-code-header-*` tokens. Pass `defineCodeBlockView({ Header })` to draw your own header from `useCodeBlock()`, and `onPick` to the menu to start the next block in the last language picked.

## License

MIT.

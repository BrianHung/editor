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
import { defineCodeBlockView, useCodeLanguageMenu } from "@editor-components/code-block/react";

const extension = union(defineBasicExtension(), defineCodeBlockView());
```

Each block gets a header (`[data-slot=code-header]`) with its language button and Copy. `content.css` styles it from the `--editor-code-header-*` tokens. Pass `defineCodeBlockView({ Header })` to draw your own header from `useCodeBlock()`.

The button opens the block's language menu. `useCodeLanguageMenu({ languages, onPick })` gives what a combobox needs: `open`, the block's `language`, the `languages` to offer, `pick`, `close`, and an `anchor`, the button, to position it against. The registry's `code-language-menu` is a Base UI `Combobox` built on it. `onPick` hears each choice, to start the next block in the last language picked.

## License

MIT.

---
"@editor-components/code-block": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): the node specs are `codeBlockSpec`, `codeFigureSpec` and `codeCaptionSpec`, as every exported spec is `<node>Spec`. The header's parts are one namespace, `CodeBlock.LanguageButton`, `CodeBlock.CopyButton`, `CodeBlock.WrapButton` and `CodeBlock.Header` (was `CodeBlockLanguageButton` …), with `CodeBlock.ButtonProps`. ⌘⌥C, ⌘Enter, ⌘⌥M and a caption's Escape are named commands, `setCodeBlock`, `exitCodeBlock` (new), `toggleCodeCaption` and `exitCodeCaption` (new), so a host moves one with `.bind(keys)` or takes it off with `.bind([])`. `codeLanguageMenuOf` is no longer exported.

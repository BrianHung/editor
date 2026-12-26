---
"@editor-components/autocomplete": minor
"@editor-components/code-block": minor
"@editor-components/embed": minor
"@editor-components/extensions": minor
"@editor-components/media": minor
"@editor-components/mentions": minor
"@editor-components/toolbar": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): a signature names its shapes rather than building them with `Pick`, `Omit` or `Partial`. `autocompletion.optionId(id, path, index)` takes the list's `path` (was the list). `BookmarkMetadata`, `CalloutOptions`, `MediaFileOptions` are interfaces of their own; `MediaFigureAttrs` (a figure's `align` and `aspectRatio`, which `MediaAttrs` extends) is what `mediaBlock.parseFigure` gives and `mediaBlock.figureAttrs` takes; `mediaBlock.setAttrs` takes a `Partial<SetMediaAttrs<N>>` and `embed.setAttrs` a `Partial<EmbedBlockAttrs>`. `useBubblePlacement` takes `BubbleAnchors`, which `UseBubbleMenu` extends. `codeBlock.markdown`, `color.markdown`, `mentions.markdown` and `formatLongDate` (`/dates/format`) take their feature's options, and a `PageResolver` returns a `MentionAttrs` (its `kind` is `"page"`).

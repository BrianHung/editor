# @editor-components/react

## 1.0.0-alpha.1

### Minor Changes

- afc069f: Breaking since `1.0.0-alpha.0`: `Editor.Root`, `Editor.Content`, `Editor.Provider` and `Editor.Static` are the parts; node and mark views as components; hooks for commands, keymaps, compartments, modes and effects. The state lives in a store outside React, read with `useSyncExternalStore`. `BubbleMenu`, `Toolbar` and `SuggestionMenu` moved to `@editor-components/toolbar` and `@editor-components/autocomplete`. Stylesheets: `tokens.css`, `theme.css`, `shadcn.css`, `content.css` and measured styles under `styles/<name>.css`; the shadcn registry is served from the docs site.

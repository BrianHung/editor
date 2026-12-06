# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: mermaid.spec.ts >> a Mermaid code block draws its diagram under the code, and shows only the diagram or only the code from its header
- Location: e2e/mermaid.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.scrollIntoViewIfNeeded: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByLabel('Mermaid demo').locator('pre[data-language=mermaid]')

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e2]:
    - banner [ref=e3]:
      - generic [ref=e4]:
        - navigation "Main" [ref=e5]:
          - link "Docs" [ref=e6] [cursor=pointer]:
            - /url: /
          - link "Gallery" [ref=e7] [cursor=pointer]:
            - /url: /gallery/
          - link "Examples" [ref=e8] [cursor=pointer]:
            - /url: /examples/
        - generic [ref=e9]:
          - link "GitHub" [ref=e10] [cursor=pointer]:
            - /url: https://github.com/BrianHung/editor
          - link "npm" [ref=e11] [cursor=pointer]:
            - /url: https://www.npmjs.com/package/@editor-components/react
          - button "Switch to dark theme" [ref=e12]
    - generic [ref=e14]:
      - complementary [ref=e15]:
        - navigation "Docs" [ref=e16]:
          - generic [ref=e17]:
            - paragraph [ref=e18]: Sections
            - list [ref=e19]:
              - listitem [ref=e20]:
                - link "Introduction" [ref=e21] [cursor=pointer]:
                  - /url: /
              - listitem [ref=e22]:
                - link "Installation" [ref=e23] [cursor=pointer]:
                  - /url: /docs/installation/
              - listitem [ref=e24]:
                - link "Styling" [ref=e25] [cursor=pointer]:
                  - /url: /docs/styling/
              - listitem [ref=e26]:
                - link "Extensions" [ref=e27] [cursor=pointer]:
                  - /url: /docs/extensions/
              - listitem [ref=e28]:
                - link "Use with ProseMirror" [ref=e29] [cursor=pointer]:
                  - /url: /docs/prosemirror/
              - listitem [ref=e30]:
                - link "Registry" [ref=e31] [cursor=pointer]:
                  - /url: /docs/registry/
          - generic [ref=e32]:
            - paragraph [ref=e33]: Components
            - list [ref=e34]:
              - listitem [ref=e35]:
                - link "Page Editor" [ref=e36] [cursor=pointer]:
                  - /url: /docs/page-editor/
              - listitem [ref=e37]:
                - link "Message Composer" [ref=e38] [cursor=pointer]:
                  - /url: /docs/message-composer/
              - listitem [ref=e39]:
                - link "Slash Menu" [ref=e40] [cursor=pointer]:
                  - /url: /docs/slash-menu/
              - listitem [ref=e41]:
                - link "Mentions" [ref=e42] [cursor=pointer]:
                  - /url: /docs/mention-menu/
              - listitem [ref=e43]:
                - link "Formatting Toolbar" [ref=e44] [cursor=pointer]:
                  - /url: /docs/formatting-toolbar/
              - listitem [ref=e45]:
                - link "Block Handle" [ref=e46] [cursor=pointer]:
                  - /url: /docs/block-handle/
              - listitem [ref=e47]:
                - link "Toggle Heading" [ref=e48] [cursor=pointer]:
                  - /url: /docs/toggle-heading/
              - listitem [ref=e49]:
                - link "Link Popover" [ref=e50] [cursor=pointer]:
                  - /url: /docs/link-popover/
              - listitem [ref=e51]:
                - link "Hover Preview" [ref=e52] [cursor=pointer]:
                  - /url: /docs/hover-preview/
              - listitem [ref=e53]:
                - link "Table" [ref=e54] [cursor=pointer]:
                  - /url: /docs/table/
              - listitem [ref=e55]:
                - link "Math" [ref=e56] [cursor=pointer]:
                  - /url: /docs/math/
              - listitem [ref=e57]:
                - link "Image" [ref=e58] [cursor=pointer]:
                  - /url: /docs/image/
              - listitem [ref=e59]:
                - link "Video" [ref=e60] [cursor=pointer]:
                  - /url: /docs/video/
              - listitem [ref=e61]:
                - link "Embed" [ref=e62] [cursor=pointer]:
                  - /url: /docs/embed/
              - listitem [ref=e63]:
                - link "Columns" [ref=e64] [cursor=pointer]:
                  - /url: /docs/columns/
              - listitem [ref=e65]:
                - link "Table of Contents" [ref=e66] [cursor=pointer]:
                  - /url: /docs/table-of-contents/
              - listitem [ref=e67]:
                - link "Code Block" [ref=e68] [cursor=pointer]:
                  - /url: /docs/code-block/
              - listitem [ref=e69]:
                - link "Emoji" [ref=e70] [cursor=pointer]:
                  - /url: /docs/emoji/
              - listitem [ref=e71]:
                - link "Find and Replace" [ref=e72] [cursor=pointer]:
                  - /url: /docs/find/
          - generic [ref=e73]:
            - paragraph [ref=e74]: Examples
            - list [ref=e75]:
              - listitem [ref=e76]:
                - link "Message box" [ref=e77] [cursor=pointer]:
                  - /url: /examples/message-box/
      - main [ref=e78]:
        - generic [ref=e79]:
          - heading "Code Block" [level=1] [ref=e80]
          - generic [ref=e81]:
            - group [ref=e82]:
              - button "Copy Page" [ref=e83]
              - button "More page options" [ref=e84]
            - generic [ref=e85]:
              - 'link "Previous: Table of Contents" [ref=e86] [cursor=pointer]':
                - /url: /docs/table-of-contents/
              - 'link "Next: Emoji" [ref=e87] [cursor=pointer]':
                - /url: /docs/emoji/
          - paragraph [ref=e88]: Code blocks with syntax highlighting, a language menu and Copy.
        - generic [ref=e89]:
          - generic [ref=e90]:
            - generic [ref=e91]:
              - textbox "Code block demo" [ref=e92]:
                - paragraph [ref=e93]:
                  - text: Type
                  - code [ref=e94]: "```"
                  - text: for a block, or pick a language from its header.
                - generic [ref=e95]:
                  - generic:
                    - 'button "Language: TypeScript" [ref=e96] [cursor=pointer]': TypeScript
                    - button "Copy code" [ref=e97] [cursor=pointer]: Copy
                    - button "Wrap code" [ref=e98] [cursor=pointer]: Wrap
                  - code [ref=e99]: "function greet(name: string) { return `Hello, ${name}!`; }"
              - textbox [aria-hidden] [ref=e100]
            - generic [ref=e101]:
              - button "Copy code" [ref=e102]
              - generic [ref=e103]:
                - code [ref=e107]: "import { defineCodeBlockView } from \"@editor-components/code-block/react\"; import { cssVariablesTheme, defineCodeHighlights } from \"@editor-components/code-highlights\"; import { pierreLanguage } from \"@editor-components/code-highlights/languages\"; import { union } from \"@editor-components/core\"; import { defineBasicExtension } from \"@editor-components/extensions\"; import { Editor } from \"@editor-components/react\"; import { CodeLanguageMenu } from \"@/components/ui/code-language-menu\"; const extension = union( defineBasicExtension(), defineCodeBlockView(), // Each language loads when a block uses it, the live tokenizer on the first edit; colored by the --editor-code-* tokens defineCodeHighlights({ highlights: () => import(\"@pierre/highlights\"), language: pierreLanguage, options: { theme: cssVariablesTheme } }), ); const content = ` <p>Type <code>\\`\\`\\`</code> for a block, or pick a language from its header.</p> <pre data-language=\"typescript\"><code>function greet(name: string) { return \\`Hello, \\${name}!\\`; }</code></pre> `; export function CodeBlockDemo() { return ( <Editor.Root extension={extension} defaultContent={content}> <Editor.Content aria-label=\"Code block demo\" className=\"w-full max-w-xl\" /> <CodeLanguageMenu /> </Editor.Root> ); }"
                - button "View Code" [ref=e109]
          - heading [level=2] [ref=e110]:
            - text: Installation
            - link "Link to this section" [ref=e111] [cursor=pointer]:
              - /url: "#installation"
              - text: "#"
          - tablist "Installation" [ref=e113]:
            - tab "Command" [selected] [ref=e114]
            - tab "Manual" [ref=e115]
            - tab "Headless" [ref=e116]
          - generic [ref=e117]:
            - generic [ref=e118]:
              - tablist "Code" [ref=e120]:
                - tab "pnpm" [ref=e121]
                - tab "npm" [selected] [ref=e122]
                - tab "yarn" [ref=e123]
                - tab "bun" [ref=e124]
              - button "Copy code" [ref=e125]
            - code [ref=e128]: npx shadcn@latest add https://editor-components.brianhung.me/r/code-language-menu.json
          - paragraph [ref=e129]:
            - text: Adds
            - code [ref=e130]: components/ui/code-language-menu.tsx
            - text: and installs the packages it uses.
          - paragraph [ref=e131]:
            - text: Set up the stylesheets once, as in
            - link "Installation" [ref=e132] [cursor=pointer]:
              - /url: /docs/installation/
            - text: .
          - heading [level=2] [ref=e133]:
            - text: Usage
            - link "Link to this section" [ref=e134] [cursor=pointer]:
              - /url: "#usage"
              - text: "#"
          - figure "tsx Copy code" [ref=e135]:
            - generic [ref=e136]:
              - generic [ref=e137]: tsx
              - button "Copy code" [ref=e138]
            - code [ref=e141]: "import { defineCodeBlockView } from \"@editor-components/code-block/react\"; import { cssVariablesTheme, defineCodeHighlights } from \"@editor-components/code-highlights\"; import { pierreLanguage } from \"@editor-components/code-highlights/languages\"; import { union } from \"@editor-components/core\"; import { defineBasicExtension } from \"@editor-components/extensions\"; import { CodeLanguageMenu } from \"@/components/ui/code-language-menu\"; const extension = union( defineBasicExtension(), defineCodeBlockView(), defineCodeHighlights({ highlights: () => import(\"@pierre/highlights\"), language: pierreLanguage, options: { theme: cssVariablesTheme } }), );"
          - figure "tsx Copy code" [ref=e142]:
            - generic [ref=e143]:
              - generic [ref=e144]: tsx
              - button "Copy code" [ref=e145]
            - code [ref=e148]: "<Editor.Root extension={extension}> <Editor.Content /> <CodeLanguageMenu /> </Editor.Root>"
          - paragraph [ref=e149]:
            - code [ref=e150]: defineBasicExtension()
            - text: includes code blocks.
            - code [ref=e151]: defineCodeBlockView()
            - text: gives each block a header with its language button and Copy. Code is plain until its language loads (about 20 KB each), then highlighted once. Pierre's live tokenizer loads next, while the browser is idle or as soon as the cursor is in code, and from then on an edit re-highlights only the lines it changed. A read-only editor never loads it.
          - table [ref=e154]:
            - rowgroup [ref=e155]:
              - row [ref=e156]:
                - columnheader "Keys" [ref=e157]
                - columnheader "Action" [ref=e158]
            - rowgroup [ref=e159]:
              - row [ref=e160]:
                - cell [ref=e161]:
                  - code [ref=e163]: "```"
                - cell "A code block" [ref=e164]
              - row [ref=e165]:
                - cell "Tab, Shift+Tab" [ref=e166]
                - cell "Indents or outdents the lines the selection touches" [ref=e168]
              - row [ref=e169]:
                - cell "Enter" [ref=e170]
                - cell "A new line at the current line's indent" [ref=e172]
              - row [ref=e173]:
                - cell "Backspace at the start" [ref=e174]
                - cell "Turns the block into a paragraph, keeping its lines" [ref=e176]
              - row [ref=e177]:
                - cell "⌘Enter" [ref=e178]
                - cell "Leaves the block" [ref=e180]
              - row [ref=e181]:
                - cell "⌘⌥C" [ref=e182]
                - cell "Makes the block code" [ref=e184]
          - paragraph [ref=e185]:
            - text: Code copied from VS Code pastes as a block in its language. HTML from GitHub, GitLab and other highlighters keeps its language. In HTML, a block is
            - code [ref=e186]: <pre data-language="typescript">
            - text: .
          - heading [level=2] [ref=e187]:
            - text: Examples
            - link "Link to this section" [ref=e188] [cursor=pointer]:
              - /url: "#examples"
              - text: "#"
          - heading [level=3] [ref=e189]:
            - text: Colors
            - link "Link to this section" [ref=e190] [cursor=pointer]:
              - /url: "#colors"
              - text: "#"
          - paragraph [ref=e191]:
            - text: With
            - code [ref=e192]: cssVariablesTheme
            - text: ", each token's color is a"
            - code [ref=e193]: "--editor-code-*"
            - text: "variable, so CSS restyles code without highlighting it again:"
          - figure "css Copy code" [ref=e194]:
            - generic [ref=e195]:
              - generic [ref=e196]: css
              - button "Copy code" [ref=e197]
            - code [ref=e200]: ".solarized { --editor-code-keyword: #859900; --editor-code-string: #2aa198; --editor-code-comment: #93a1a1; }"
          - paragraph [ref=e201]:
            - text: Leave
            - code [ref=e202]: options
            - text: out for Pierre Light and Pierre Dark, or pass any Shiki-compatible theme.
          - heading [level=2] [ref=e203]:
            - text: API Reference
            - link "Link to this section" [ref=e204] [cursor=pointer]:
              - /url: "#api-reference"
              - text: "#"
          - heading [level=3] [ref=e205]:
            - text: CodeLanguageMenu
            - link "Link to this section" [ref=e206] [cursor=pointer]:
              - /url: "#codelanguagemenu"
              - text: "#"
          - table [ref=e209]:
            - rowgroup [ref=e210]:
              - row [ref=e211]:
                - columnheader "Prop" [ref=e212]
                - columnheader "Type" [ref=e213]
                - columnheader "Default" [ref=e214]
            - rowgroup [ref=e215]:
              - row [ref=e216]:
                - cell "languages" [ref=e217]
                - cell "readonly CodeLanguage[]" [ref=e218]
                - cell [ref=e219]:
                  - code [ref=e220]: CODE_LANGUAGES
              - row [ref=e221]:
                - cell "The languages to offer." [ref=e222]
              - row [ref=e224]:
                - cell "onPick" [ref=e225]
                - 'cell "(language: string) => void" [ref=e226]'
                - cell "—" [ref=e227]
              - row [ref=e228]:
                - cell "Hears each choice, to start the next block in it." [ref=e229]
              - row [ref=e231]:
                - cell "className" [ref=e232]
                - cell "string" [ref=e233]
                - cell "—" [ref=e234]
              - row [ref=e235]:
                - cell "Classes for the popup." [ref=e236]
          - heading [level=3] [ref=e238]:
            - text: Commands
            - link "Link to this section" [ref=e239] [cursor=pointer]:
              - /url: "#commands"
              - text: "#"
          - generic [ref=e240]:
            - generic [ref=e241]:
              - term [ref=e242]: "setCodeBlock({ language }?), setCodeLanguage(pos, language)"
              - definition [ref=e243]: Makes the block code, or sets a block's language.
            - generic [ref=e244]:
              - term [ref=e245]: indentCode(), outdentCode(), newlineKeepingIndent()
              - definition [ref=e246]: Tab, Shift+Tab and Enter inside a block.
            - generic [ref=e247]:
              - term [ref=e248]: codeBlockToParagraph()
              - definition [ref=e249]: Turns the block back into paragraphs.
            - generic [ref=e250]:
              - term [ref=e251]: CODE_LANGUAGES, languageLabel(id), normalizeLanguage(name)
              - definition [ref=e252]:
                - text: The languages, their display names, and an alias such as
                - code [ref=e253]: ts
                - text: resolved to
                - code [ref=e254]: typescript
                - text: .
      - complementary [ref=e255]:
        - navigation "On this page" [ref=e257]:
          - link "On this page" [ref=e258] [cursor=pointer]:
            - /url: "#"
          - list [ref=e260]:
            - listitem [ref=e261]:
              - link "Installation" [ref=e262] [cursor=pointer]:
                - /url: "#installation"
            - listitem [ref=e263]:
              - link "Usage" [ref=e264] [cursor=pointer]:
                - /url: "#usage"
            - listitem [ref=e265]:
              - link "Examples" [ref=e266] [cursor=pointer]:
                - /url: "#examples"
            - listitem [ref=e267]:
              - link "Colors" [ref=e268] [cursor=pointer]:
                - /url: "#colors"
            - listitem [ref=e269]:
              - link "API Reference" [ref=e270] [cursor=pointer]:
                - /url: "#api-reference"
            - listitem [ref=e271]:
              - link "CodeLanguageMenu" [ref=e272] [cursor=pointer]:
                - /url: "#codelanguagemenu"
            - listitem [ref=e273]:
              - link "Commands" [ref=e274] [cursor=pointer]:
                - /url: "#commands"
    - contentinfo [ref=e275]:
      - text: Built on
      - link "ProseMirror" [ref=e276] [cursor=pointer]:
        - /url: https://prosemirror.net
      - text: . MIT License.
  - alert [ref=e277]
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("a Mermaid code block draws its diagram under the code, and shows only the diagram or only the code from its header", async ({ page }) => {
  4  |   await page.goto("/docs/code-block/");
  5  |   const text = page.getByLabel("Mermaid demo");
  6  |   const block = text.locator("pre[data-language=mermaid]");
  7  |   const code = block.locator("> code");
  8  |   const diagram = block.getByRole("img", { name: "Diagram" });
> 9  |   await block.scrollIntoViewIfNeeded();
     |               ^ Error: locator.scrollIntoViewIfNeeded: Test timeout of 30000ms exceeded.
  10 |   await expect(diagram.locator("svg")).toBeVisible();
  11 |   await expect(diagram).toContainText("Published");
  12 |   await expect(code).toBeVisible();
  13 | 
  14 |   await block.hover();
  15 |   await block.getByRole("button", { name: "Show: Split" }).click();
  16 |   await page.getByRole("menuitemradio", { name: "Preview" }).click();
  17 |   await expect(code).toBeHidden();
  18 |   await expect(diagram).toBeVisible();
  19 | 
  20 |   await block.hover();
  21 |   await block.getByRole("button", { name: "Show: Preview" }).click();
  22 |   await page.getByRole("menuitemradio", { name: "Code" }).click();
  23 |   await expect(code).toBeVisible();
  24 |   await expect(diagram).toBeHidden();
  25 | });
  26 | 
```
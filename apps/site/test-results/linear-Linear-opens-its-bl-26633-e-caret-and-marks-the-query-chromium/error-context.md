# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: linear.spec.ts >> Linear: / opens its blocks below the caret, and marks the query
- Location: e2e/linear.spec.ts:13:1

# Error details

```
Error: expect(received).toBeGreaterThan(expected)

Expected: > 695.765625
Received:   648
```

# Page snapshot

```yaml
- generic [ref=e1]:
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
          - generic [ref=e80]:
            - generic [ref=e81]:
              - heading "Editor Components" [level=1] [ref=e82]
              - generic [ref=e83]:
                - group [ref=e84]:
                  - button "Copy Page" [ref=e85]
                  - button "More page options" [ref=e86]
                - generic [ref=e87]:
                  - button "Previous" [disabled]
                  - 'link "Next: Installation" [ref=e88] [cursor=pointer]':
                    - /url: /docs/installation/
              - paragraph [ref=e89]: Unstyled, composable rich-text editor for React, on ProseMirror.
            - generic [ref=e90]:
              - tablist "Style" [ref=e92]:
                - tab "Notion" [ref=e93]
                - tab "Linear" [selected] [ref=e94]
                - tab "Slack" [ref=e95]
                - tab "Claude" [ref=e96]
                - tab "ChatGPT" [ref=e97]
              - generic [ref=e98]:
                - region "Linear" [ref=e100]:
                  - generic [aria-hidden] [ref=e101]:
                    - generic [ref=e102]:
                      - generic [ref=e103]: A
                      - generic [ref=e104]: Atlas
                      - generic [ref=e109]: Issues
                    - generic [ref=e114]:
                      - generic [ref=e115]: ENG-482
                      - generic [ref=e116]: Menus open at the caret
                  - generic [ref=e131]:
                    - heading "Menus open at the caret" [level=1] [ref=e132]
                    - generic [ref=e133]:
                      - textbox "Issue description" [ref=e134]:
                        - paragraph [ref=e135]: The editor menus should open where the caret is, and keys go to the menu while it's open.
                        - list [ref=e136]:
                          - listitem [ref=e137]:
                            - paragraph [ref=e138]: Slash menu
                          - listitem [ref=e139]:
                            - paragraph [ref=e140]:
                              - text: Mentions, with
                              - code [ref=e141]: "@"
                      - textbox [aria-hidden] [ref=e142]
                      - button "Add emoji" [ref=e144]
                    - generic [aria-hidden] [ref=e155]: Add sub-issues
                    - generic [ref=e161]:
                      - heading "Activity" [level=2] [ref=e162]
                      - generic [aria-hidden] [ref=e163]:
                        - generic [ref=e164]: Unsubscribe
                        - generic [aria-hidden] [ref=e165]: AL
                    - generic [ref=e166]:
                      - generic [aria-hidden] [ref=e167]: KJ
                      - generic [ref=e168]: Katherine Johnson created the issue · 3mo ago
                    - generic [ref=e169]:
                      - article [ref=e170]:
                        - generic [ref=e171]:
                          - generic [aria-hidden] [ref=e172]: GH
                          - generic [ref=e173]: Grace Hopper
                          - generic [ref=e174]: 2d ago
                        - paragraph [ref=e175]: "Repro'd on Safari 18: the menu opened under the toolbar when the page was scrolled. Flipping it fixes it."
                      - article [ref=e176]:
                        - generic [ref=e177]:
                          - generic [aria-hidden] [ref=e178]: AT
                          - generic [ref=e179]: Alan Turing
                          - generic [ref=e180]: 1d ago
                        - paragraph [ref=e181]: Nice catch. Shipping the fix with the next release.
                    - generic [ref=e182]:
                      - generic [ref=e183]:
                        - textbox "Leave a comment…" [active] [ref=e184]:
                          - paragraph [ref=e185]: /numb
                        - button "Send" [ref=e194]
                      - listbox "Blocks" [ref=e203]:
                        - group "Lists" [ref=e204]:
                          - option "Numbered list ⌘ ⇧ 9" [selected] [ref=e205]:
                            - generic [ref=e217]:
                              - mark [ref=e218]: Numb
                              - text: ered list
                            - generic [ref=e219]:
                              - generic [ref=e220]: ⌘
                              - generic [ref=e221]: ⇧
                              - generic [ref=e222]: "9"
                - generic [ref=e225]:
                  - generic [ref=e226]:
                    - tablist "File" [ref=e228]:
                      - tab "page-editor.tsx" [selected] [ref=e229]
                      - tab "scene.tsx" [ref=e231]
                      - tab "style.css" [ref=e233]
                    - button "Copy code" [ref=e235]
                  - generic [ref=e237]:
                    - code [ref=e241]: "\"use client\"; import { defineBlockIds } from \"@editor-components/block-ids\"; import { defineCodeBlockView, useCodeBlock } from \"@editor-components/code-block/react\"; import { cssVariablesTheme, defineCodeHighlights } from \"@editor-components/code-highlights\"; import { defineColumns } from \"@editor-components/columns\"; import { pierreLanguage } from \"@editor-components/code-highlights/languages\"; import { type Content, type Extension, union } from \"@editor-components/core\"; import { defineBasicExtension, definePlaceholder } from \"@editor-components/extensions\"; import { openLinkEditor } from \"@editor-components/extensions/link\"; import { defineEmoji } from \"@editor-components/emoji\"; import { defineMentions, type MentionsOptions } from \"@editor-components/mentions\"; import { defineMentionViews } from \"@editor-components/mentions/react\"; import { defineFind } from \"@editor-components/find\"; import { defineImage, type ImageOptions } from \"@editor-components/image\"; import { defineImageViews } from \"@editor-components/image/react\"; import { Editor } from \"@editor-components/react\"; import { defineMath } from \"@editor-components/math\"; import { defineMathViews } from \"@editor-components/math/react\"; import { defineTable } from \"@editor-components/table\"; import { defineTableOfContents, isHeading } from \"@editor-components/toc\"; import type { Node } from \"prosemirror-model\"; import type { EditorView } from \"prosemirror-view\"; import type { ReactNode } from \"react\"; import { BlockActionsButton, BlockHandle, type BlockMenuOptions } from \"@/components/ui/block-handle\"; import { EditorIcons } from \"@/components/ui/editor-icons\"; import { EditorTooltip } from \"@/components/ui/editor-tooltip\"; import { CodeLanguageMenu } from \"@/components/ui/code-language-menu\"; import { defineLastColorKey } from \"@/components/ui/color-menu\"; import { ColumnControls } from \"@/components/ui/column-controls\"; import { EmojiMenu } from \"@/components/ui/emoji-menu\"; import { FindBar, findHighlights } from \"@/components/ui/find-bar\"; import { ImageControls } from \"@/components/ui/image-controls\"; import { cn } from \"@/lib/utils\"; import { BubbleToolbar } from \"@/components/ui/formatting-toolbar\"; import { LinkPopover, type LinkSuggestion } from \"@/components/ui/link-popover\"; import { MathEditor } from \"@/components/ui/math-editor\"; import { type SlashItem, SlashMenu } from \"@/components/ui/slash-menu\"; import { defineTableOfContentsBlock } from \"@/components/ui/table-of-contents\"; import { TableControls } from \"@/components/ui/table-controls\"; export interface PageOptions { placeholder?: string; /** Options for `defineMentions`: whether a mention can be selected, what Backspace after one does. */ mentions?: MentionsOptions; /** Options for `defineImage`: where pasted, dropped and chosen image files are uploaded. */ images?: ImageOptions; /** Ids on every block, for links to a block (Copy link). Default true; false gives only headings ids, for the table of contents. */ blockIds?: boolean; } const headerIcon = \"inline-flex size-(--editor-code-header-height) items-center justify-center p-0\"; /** * A code block's header: its language, which opens the language menu, and Copy, Wrap and the * block's menu (⋯), shown while the block is hovered or focused. */ function CodeHeader() { const { label, editable, menuOpen, toggleMenu, copied, copy, wrap, toggleWrap, getPos } = useCodeBlock(); return ( <> <button type=\"button\" data-slot=\"code-language\" className=\"inline-flex items-center gap-1 whitespace-nowrap\" aria-label={`Language: ${label}`} aria-haspopup=\"dialog\" aria-expanded={menuOpen} aria-disabled={editable ? undefined : true} onMouseDown={(e) => e.preventDefault()} onClick={toggleMenu} > {label} <EditorIcons.chevronDown aria-hidden className=\"size-2.5\" /> </button> <span data-slot=\"code-actions\" className=\"flex\"> <EditorTooltip label={copied ? \"Copied\" : \"Copy code\"}> <button type=\"button\" data-slot=\"code-copy\" data-copied={copied ? \"\" : undefined} aria-label=\"Copy code\" className={headerIcon} onMouseDown={(e) => e.preventDefault()} onClick={copy} > {copied ? <EditorIcons.check aria-hidden className=\"size-4\" /> : <EditorIcons.copy aria-hidden className=\"size-4\" />} </button> </EditorTooltip> {editable && ( <> <EditorTooltip label=\"Wrap code\"> <button type=\"button\" data-slot=\"code-wrap\" aria-label=\"Wrap code\" aria-pressed={wrap} className={headerIcon} onMouseDown={(e) => e.preventDefault()} onClick={toggleWrap} > <EditorIcons.wrap aria-hidden className=\"size-4\" /> </button> </EditorTooltip> <BlockActionsButton getPos={getPos} className={headerIcon} /> </> )} </span> </> ); } /** * A page's extensions: every block, highlighted code with a language menu, tables, equations, * images, columns, a table of contents, find and replace, `:shortcode:` emoji, mentions and a placeholder; * ⌘⇧H applies the color picked last. The `/`, `@` and `:` menus add their own completions. */ export function definePage({ placeholder = \"Write, or type '/' for commands…\", mentions, images, blockIds = true }: PageOptions = {}) { return union( defineBasicExtension(), defineLastColorKey(), defineCodeBlockView({ Header: CodeHeader }), // Code colors are `--editor-code-*` variables, so a style restyles code with CSS. defineCodeHighlights({ highlights: () => import(\"@pierre/highlights\"), language: pierreLanguage, options: { theme: cssVariablesTheme } }), defineTable(), defineFind(), defineMath(), defineMathViews(), defineImage(images), defineImageViews(), defineColumns(), defineEmoji(), defineMentions(mentions), defineMentionViews(), // Each block's id, for links to it; at least each heading's, for the table of contents' links. defineBlockIds(blockIds ? {} : { types: isHeading }), defineTableOfContents(), defineTableOfContentsBlock(), definePlaceholder({ text: (block) => (block.type === \"heading\" ? `Heading ${block.attrs.level}` : placeholder) }), ); } const page = definePage(); /** The link popover's field, for the selection: a toolbar's Link button. */ export const openLink = (view: EditorView) => openLinkEditor()(view.state, view.dispatch, view); export interface PageEditorProps { defaultContent?: Content; /** Your own extensions instead of `definePage()`. Read once. */ extension?: Extension; onDocChange?: (doc: Node) => void; className?: string; /** The text's accessible name. */ label?: string; /** The toolbar over selected text, instead of `BubbleToolbar`'s default row: a `<BubbleToolbar>` of your own buttons. */ toolbar?: ReactNode; /** Your own `/` menu, instead of the basic blocks: `<SlashMenu items={…} />`; `null` for none, when another part opens one. */ slashMenu?: ReactNode; /** The `/` menu's blocks, for the default menu; `basicBlocks` when unset. */ slashItems?: SlashItem[]; /** What the host adds to each block's menu: its comment, suggestion, last edit and own actions. */ blockMenu?: BlockMenuOptions; /** Pages offered under the link field (⌘K), \"Recents\"; none when unset. */ linkSuggestions?: LinkSuggestion[]; /** More parts inside the editor: a mention menu, an `EmojiPickerButton`. */ children?: ReactNode; } /** * A page: the text, `/` and `:` menus, a toolbar over the selection, a handle beside each block (⌘/ * for its menu), the link at the cursor (⌘K), and find and replace (⌘F). */ export function PageEditor({ defaultContent, extension = page, onDocChange, className, label = \"Page text\", toolbar, slashMenu, slashItems, blockMenu, linkSuggestions, children, }: PageEditorProps) { return ( <Editor.Root extension={extension} defaultContent={defaultContent} onDocChange={onDocChange}> <Editor.Content className={cn(findHighlights, className)} aria-label={label} /> {slashMenu === undefined ? <SlashMenu items={slashItems} /> : slashMenu} <BlockHandle {...blockMenu} /> <EmojiMenu /> {toolbar ?? <BubbleToolbar onLink={openLink} />} <LinkPopover suggestions={linkSuggestions} /> <MathEditor /> <ImageControls /> <ColumnControls /> <CodeLanguageMenu /> <TableControls /> <FindBar /> {children} </Editor.Root> ); }"
                    - button "View Code" [ref=e243]
          - generic [ref=e244]:
            - heading [level=2] [ref=e245]:
              - text: Introduction
              - link "Link to this section" [ref=e246] [cursor=pointer]:
                - /url: "#introduction"
                - text: "#"
            - paragraph [ref=e247]: "Editor Components is a rich-text editor for React made of small parts: extensions that add nodes, marks and keys, headless React parts that render no styles, and styled components you copy into your project with the shadcn/ui CLI. The editor is ProseMirror's own state and view, so any ProseMirror command or plugin works with it."
            - paragraph [ref=e248]:
              - text: The packages are in prerelease (
              - code [ref=e249]: 1.0.0-alpha
              - text: ), and the API can change between alphas.
          - generic [ref=e250]:
            - heading [level=2] [ref=e251]:
              - text: Get started
              - link "Link to this section" [ref=e252] [cursor=pointer]:
                - /url: "#get-started"
                - text: "#"
            - paragraph [ref=e253]: "Add the page editor with the shadcn/ui CLI:"
            - generic [ref=e254]:
              - generic [ref=e255]:
                - tablist "Code" [ref=e257]:
                  - tab "pnpm" [ref=e258]
                  - tab "npm" [selected] [ref=e259]
                  - tab "yarn" [ref=e260]
                  - tab "bun" [ref=e261]
                - button "Copy code" [ref=e262]
              - code [ref=e265]: npx shadcn@latest add https://editor-components.brianhung.me/r/page-editor.json
            - paragraph [ref=e266]: "Then import the stylesheets into your CSS:"
            - figure "app/globals.css Copy code" [ref=e267]:
              - generic [ref=e268]:
                - generic [ref=e269]: app/globals.css
                - button "Copy code" [ref=e270]
              - code [ref=e273]: "@import \"tailwindcss\"; @import \"@editor-components/react/tokens.css\"; @import \"@editor-components/react/theme.css\"; @import \"@editor-components/react/shadcn.css\"; @import \"@editor-components/react/content.css\"; @import \"@editor-components/math/katex.css\";"
            - figure "app/page.tsx Copy code" [ref=e274]:
              - generic [ref=e275]:
                - generic [ref=e276]: app/page.tsx
                - button "Copy code" [ref=e277]
              - code [ref=e280]: "import { PageEditor } from \"@/components/page-editor\"; export default function Page() { return <PageEditor defaultContent=\"<h1>Launch plan</h1><p></p>\" />; }"
            - paragraph [ref=e281]:
              - link "Installation" [ref=e282] [cursor=pointer]:
                - /url: /docs/installation/
              - text: covers manual setup and the headless parts.
              - link "Styling" [ref=e283] [cursor=pointer]:
                - /url: /docs/styling/
              - text: covers plain CSS, Tailwind CSS and StyleX.
          - generic [ref=e284]:
            - heading [level=2] [ref=e285]:
              - text: Components
              - link "Link to this section" [ref=e286] [cursor=pointer]:
                - /url: "#components"
                - text: "#"
            - generic [ref=e287]:
              - link "Page Editor A document editor with a slash menu, a toolbar over the selection, block handles, tables, equations and code." [ref=e288] [cursor=pointer]:
                - /url: /docs/page-editor/
                - generic [ref=e290]:
                  - generic [ref=e291]: Page Editor
                  - generic [ref=e292]: A document editor with a slash menu, a toolbar over the selection, block handles, tables, equations and code.
              - link "Message Composer A message box. Enter sends, Shift+Enter breaks the line, and typing @, / or a colon opens a menu." [ref=e293] [cursor=pointer]:
                - /url: /docs/message-composer/
                - generic [ref=e295]:
                  - generic [ref=e296]: Message Composer
                  - generic [ref=e297]: A message box. Enter sends, Shift+Enter breaks the line, and typing @, / or a colon opens a menu.
              - link "Slash Menu A menu of blocks, opened by typing / and filtered as you type." [ref=e298] [cursor=pointer]:
                - /url: /docs/slash-menu/
                - generic [ref=e300]:
                  - generic [ref=e301]: Slash Menu
                  - generic [ref=e302]: A menu of blocks, opened by typing / and filtered as you type.
              - link "Mentions A menu of people, pages, issues, channels or anything else, opened by typing @. Picking one inserts a mention of it." [ref=e303] [cursor=pointer]:
                - /url: /docs/mention-menu/
                - generic [ref=e305]:
                  - generic [ref=e306]: Mentions
                  - generic [ref=e307]: A menu of people, pages, issues, channels or anything else, opened by typing @. Picking one inserts a mention of it.
              - link "Formatting Toolbar Buttons for bold, italic and the other marks, as a row or over the selected text." [ref=e308] [cursor=pointer]:
                - /url: /docs/formatting-toolbar/
                - generic [ref=e310]:
                  - generic [ref=e311]: Formatting Toolbar
                  - generic [ref=e312]: Buttons for bold, italic and the other marks, as a row or over the selected text.
              - link "Block Handle A handle beside the block under the pointer, to drag it or open its menu." [ref=e313] [cursor=pointer]:
                - /url: /docs/block-handle/
                - generic [ref=e315]:
                  - generic [ref=e316]: Block Handle
                  - generic [ref=e317]: A handle beside the block under the pointer, to drag it or open its menu.
              - link "Toggle Heading A heading whose blocks fold away under it." [ref=e318] [cursor=pointer]:
                - /url: /docs/toggle-heading/
                - generic [ref=e320]:
                  - generic [ref=e321]: Toggle Heading
                  - generic [ref=e322]: A heading whose blocks fold away under it.
              - link "Link Popover The link at the cursor, to open, copy, edit or remove." [ref=e323] [cursor=pointer]:
                - /url: /docs/link-popover/
                - generic [ref=e325]:
                  - generic [ref=e326]: Link Popover
                  - generic [ref=e327]: The link at the cursor, to open, copy, edit or remove.
              - link "Hover Preview A card when the pointer rests on a link or a mention, holding what you choose." [ref=e328] [cursor=pointer]:
                - /url: /docs/hover-preview/
                - generic [ref=e330]:
                  - generic [ref=e331]: Hover Preview
                  - generic [ref=e332]: A card when the pointer rests on a link or a mention, holding what you choose.
              - link "Table Tables with a menu for each row and column, and bars to add a line." [ref=e333] [cursor=pointer]:
                - /url: /docs/table/
                - generic [ref=e335]:
                  - generic [ref=e336]: Table
                  - generic [ref=e337]: Tables with a menu for each row and column, and bars to add a line.
              - link "Math Inline and block equations in TeX, rendered with KaTeX and edited in a popover." [ref=e338] [cursor=pointer]:
                - /url: /docs/math/
                - generic [ref=e340]:
                  - generic [ref=e341]: Math
                  - generic [ref=e342]: Inline and block equations in TeX, rendered with KaTeX and edited in a popover.
              - link "Image Images on their own line, with a caption, alignment and a width, and images in a line of text. Paste, drop or upload them." [ref=e343] [cursor=pointer]:
                - /url: /docs/image/
                - generic [ref=e345]:
                  - generic [ref=e346]: Image
                  - generic [ref=e347]: Images on their own line, with a caption, alignment and a width, and images in a line of text. Paste, drop or upload them.
              - link "Video Video files in the browser's own player, uploaded or linked, with a caption, alignment and a width. Links to video sites become embeds." [ref=e348] [cursor=pointer]:
                - /url: /docs/video/
                - generic [ref=e350]:
                  - generic [ref=e351]: Video
                  - generic [ref=e352]: Video files in the browser's own player, uploaded or linked, with a caption, alignment and a width. Links to video sites become embeds.
              - link "Embed Videos, designs, maps and songs from a pasted link, in sandboxed frames; links as bookmark cards." [ref=e353] [cursor=pointer]:
                - /url: /docs/embed/
                - generic [ref=e355]:
                  - generic [ref=e356]: Embed
                  - generic [ref=e357]: Videos, designs, maps and songs from a pasted link, in sandboxed frames; links as bookmark cards.
              - link "Columns Blocks side by side. Drop a block beside another, or start a row from the / menu, and drag the gap to set their widths." [ref=e358] [cursor=pointer]:
                - /url: /docs/columns/
                - generic [ref=e360]:
                  - generic [ref=e361]: Columns
                  - generic [ref=e362]: Blocks side by side. Drop a block beside another, or start a row from the / menu, and drag the gap to set their widths.
              - link "Table of Contents A block that lists the page's headings and an outline at its right edge, both drawn from the headings as they are." [ref=e363] [cursor=pointer]:
                - /url: /docs/table-of-contents/
                - generic [ref=e365]:
                  - generic [ref=e366]: Table of Contents
                  - generic [ref=e367]: A block that lists the page's headings and an outline at its right edge, both drawn from the headings as they are.
              - link "Code Block Code blocks with syntax highlighting, a language menu and Copy." [ref=e368] [cursor=pointer]:
                - /url: /docs/code-block/
                - generic [ref=e370]:
                  - generic [ref=e371]: Code Block
                  - generic [ref=e372]: Code blocks with syntax highlighting, a language menu and Copy.
              - link "Emoji Emoji by shortcode, from a menu or from a picker, stored as plain Unicode text." [ref=e373] [cursor=pointer]:
                - /url: /docs/emoji/
                - generic [ref=e375]:
                  - generic [ref=e376]: Emoji
                  - generic [ref=e377]: Emoji by shortcode, from a menu or from a picker, stored as plain Unicode text.
              - link "Find and Replace Find in the text with ⌘F, with options for case, whole words and regular expressions." [ref=e378] [cursor=pointer]:
                - /url: /docs/find/
                - generic [ref=e380]:
                  - generic [ref=e381]: Find and Replace
                  - generic [ref=e382]: Find in the text with ⌘F, with options for case, whole words and regular expressions.
          - generic [ref=e383]:
            - heading [level=2] [ref=e384]:
              - text: Packages
              - link "Link to this section" [ref=e385] [cursor=pointer]:
                - /url: "#packages"
                - text: "#"
            - paragraph [ref=e386]: Each feature is its own package; install only the ones you use.
            - table [ref=e389]:
              - rowgroup [ref=e390]:
                - row [ref=e391]:
                  - columnheader "Package" [ref=e392]
                  - columnheader "Contents" [ref=e393]
              - rowgroup [ref=e394]:
                - row [ref=e395]:
                  - cell [ref=e396]:
                    - code [ref=e398]: "@editor-components/core"
                  - cell [ref=e399]:
                    - text: Extensions,
                    - code [ref=e400]: union
                    - text: ", facets, commands and helpers. No UI."
                - row [ref=e401]:
                  - cell [ref=e402]:
                    - code [ref=e404]: "@editor-components/extensions"
                  - cell "Nodes, marks, keys and input rules, one extension per feature." [ref=e405]
                - row [ref=e406]:
                  - cell [ref=e407]:
                    - code [ref=e409]: "@editor-components/react"
                  - cell "Headless parts and hooks, and the tokens and stylesheets." [ref=e410]
                - row [ref=e411]:
                  - cell [ref=e412]:
                    - code [ref=e414]: "@editor-components/table"
                  - cell "Tables, and row and column controls for React." [ref=e415]
                - row [ref=e416]:
                  - cell [ref=e417]:
                    - code [ref=e419]: "@editor-components/math"
                  - cell "Inline and block equations, rendered with KaTeX." [ref=e420]
                - row [ref=e421]:
                  - cell [ref=e422]:
                    - code [ref=e424]: "@editor-components/media"
                  - 'cell "What image, video and embed blocks share: captions, resizing, alignment, a picker, uploads." [ref=e425]'
                - row [ref=e426]:
                  - cell [ref=e427]:
                    - code [ref=e429]: "@editor-components/image"
                  - cell "Image blocks with captions, resizing and alignment, and images in a line; paste, drop and upload." [ref=e430]
                - row [ref=e431]:
                  - cell [ref=e432]:
                    - code [ref=e434]: "@editor-components/video"
                  - cell "Video files in the browser's player, uploaded or linked." [ref=e435]
                - row [ref=e436]:
                  - cell [ref=e437]:
                    - code [ref=e439]: "@editor-components/hover-preview"
                  - cell "When to show a card for the link or mention under the pointer." [ref=e440]
                - row [ref=e441]:
                  - cell [ref=e442]:
                    - code [ref=e444]: "@editor-components/embed"
                  - cell "Embeds in sandboxed frames, and bookmark cards." [ref=e445]
                - row [ref=e446]:
                  - cell [ref=e447]:
                    - code [ref=e449]: "@editor-components/columns"
                  - cell "Blocks side by side, made by dropping a block beside another, with widths you drag." [ref=e450]
                - row [ref=e451]:
                  - cell [ref=e452]:
                    - code [ref=e454]: "@editor-components/code-block"
                  - 'cell "Code blocks: languages, indenting, a header with a language menu." [ref=e455]'
                - row [ref=e456]:
                  - cell [ref=e457]:
                    - code [ref=e459]: "@editor-components/code-highlights"
                  - cell "Syntax highlighting for code blocks." [ref=e460]
                - row [ref=e461]:
                  - cell [ref=e462]:
                    - code [ref=e464]: "@editor-components/mentions"
                  - cell "Mentions of people, pages, issues, channels and kinds of your own." [ref=e465]
                - row [ref=e466]:
                  - cell [ref=e467]:
                    - code [ref=e469]: "@editor-components/emoji"
                  - cell [ref=e470]:
                    - code [ref=e471]: ":shortcode:"
                    - text: emoji, a menu and a picker.
                - row [ref=e472]:
                  - cell [ref=e473]:
                    - code [ref=e475]: "@editor-components/find"
                  - cell "Find and replace." [ref=e476]
                - row [ref=e477]:
                  - cell [ref=e478]:
                    - code [ref=e480]: "@editor-components/autocomplete"
                  - cell "Completions from sources that answer now or later." [ref=e481]
                - row [ref=e482]:
                  - cell [ref=e483]:
                    - code [ref=e485]: "@editor-components/comments"
                  - cell "Comment anchors that map through every change." [ref=e486]
                - row [ref=e487]:
                  - cell [ref=e488]:
                    - code [ref=e490]: "@editor-components/review"
                  - cell "The changes between two documents, with accept and reject." [ref=e491]
                - row [ref=e492]:
                  - cell [ref=e493]:
                    - code [ref=e495]: "@editor-components/block-ids"
                  - cell "Stable ids on blocks." [ref=e496]
      - complementary [ref=e497]:
        - navigation "On this page" [ref=e499]:
          - link "On this page" [ref=e500] [cursor=pointer]:
            - /url: "#"
          - list [ref=e502]:
            - listitem [ref=e503]:
              - link "Introduction" [ref=e504] [cursor=pointer]:
                - /url: "#introduction"
            - listitem [ref=e505]:
              - link "Get started" [ref=e506] [cursor=pointer]:
                - /url: "#get-started"
            - listitem [ref=e507]:
              - link "Components" [ref=e508] [cursor=pointer]:
                - /url: "#components"
            - listitem [ref=e509]:
              - link "Packages" [ref=e510] [cursor=pointer]:
                - /url: "#packages"
    - contentinfo [ref=e511]:
      - text: Built on
      - link "ProseMirror" [ref=e512] [cursor=pointer]:
        - /url: https://prosemirror.net
      - text: . MIT License.
  - alert [ref=e513]
```

# Test source

```ts
  1  | import { expect, type Page, test } from "@playwright/test";
  2  | 
  3  | /** The Linear scene's comment box, empty and focused. */
  4  | async function comment(page: Page) {
  5  |   await page.goto("/");
  6  |   await page.getByRole("tab", { name: "Linear" }).click();
  7  |   const scene = page.getByRole("region", { name: "Linear" });
  8  |   const box = scene.getByRole("textbox").last();
  9  |   await box.click();
  10 |   return { scene, box };
  11 | }
  12 | 
  13 | test("Linear: / opens its blocks below the caret, and marks the query", async ({ page }) => {
  14 |   const { box } = await comment(page);
  15 |   await page.keyboard.type("/numb");
  16 |   const menu = page.getByRole("listbox", { name: "Blocks" });
  17 |   await expect(menu).toBeVisible();
  18 |   await expect(menu.getByRole("option")).toHaveText([/Numbered list/]);
  19 |   await expect(box.locator("[data-autocomplete-query]")).toHaveText("/numb");
  20 |   const caret = await box.boundingBox();
  21 |   const at = await menu.boundingBox();
> 22 |   expect(at?.y ?? 0).toBeGreaterThan(caret?.y ?? 0);
     |                      ^ Error: expect(received).toBeGreaterThan(expected)
  23 |   await page.keyboard.press("Escape");
  24 |   await expect(menu).toBeHidden();
  25 |   await expect(box).toHaveText("/numb");
  26 |   await expect(box.locator("[data-autocomplete-query]")).toHaveCount(0);
  27 | });
  28 | 
  29 | test("Linear: Enter in the comment box's menu picks the block and sends nothing", async ({ page }) => {
  30 |   const { scene, box } = await comment(page);
  31 |   const before = await scene.locator("article").count();
  32 |   await page.keyboard.type("/numb");
  33 |   await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option")).toHaveText([/Numbered list/]);
  34 |   await page.keyboard.press("Enter");
  35 |   await expect(box.locator("ol")).toHaveCount(1);
  36 |   await expect(scene.locator("article")).toHaveCount(before);
  37 | });
  38 | 
  39 | test("Linear: Enter with no results keeps the text and sends nothing", async ({ page }) => {
  40 |   const { scene, box } = await comment(page);
  41 |   const before = await scene.locator("article").count();
  42 |   await page.keyboard.type("/zzzz");
  43 |   await expect(page.getByRole("listbox", { name: "Blocks" })).toContainText("No results found");
  44 |   await page.keyboard.press("Enter");
  45 |   await expect(box).toHaveText("/zzzz");
  46 |   await expect(scene.locator("article")).toHaveCount(before);
  47 | });
  48 | 
  49 | test("Linear: a mention is one atom, and one Backspace deletes it", async ({ page }) => {
  50 |   const { box } = await comment(page);
  51 |   await page.keyboard.type("hi @gra");
  52 |   await expect(page.getByRole("listbox", { name: "People" })).toContainText("Users");
  53 |   await page.keyboard.press("Enter");
  54 |   await expect(box.locator("[data-mention]")).toHaveText("@Grace Hopper");
  55 |   await page.keyboard.press("Backspace");
  56 |   await page.keyboard.press("Backspace");
  57 |   await expect(box.locator("[data-mention]")).toHaveCount(0);
  58 |   await expect(box).toHaveText("hi ");
  59 | });
  60 | 
  61 | test("Linear: ⌘⇧9 makes a numbered list", async ({ page }) => {
  62 |   const { box } = await comment(page);
  63 |   await page.keyboard.type("one");
  64 |   await page.keyboard.press("ControlOrMeta+Shift+9");
  65 |   await expect(box.locator("ol li")).toHaveText("one");
  66 | });
  67 | 
  68 | test("Linear: the selection toolbar runs in Linear's order", async ({ page }) => {
  69 |   await page.goto("/");
  70 |   await page.getByRole("tab", { name: "Linear" }).click();
  71 |   const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  72 |   await text.locator("p").first().click();
  73 |   await page.keyboard.press("End");
  74 |   await page.keyboard.press("Shift+Home");
  75 |   const bar = page.getByRole("toolbar", { name: "Formatting" });
  76 |   await expect(bar).toBeVisible();
  77 |   const labels = await bar.locator(":scope > *").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  78 |   expect(labels).toEqual(["Text style: Regular text", "Bold", "Italic", "Strikethrough", "Underline", "Link", "Quote", "Code", "Code block", "List"]);
  79 |   await bar.getByRole("button", { name: /Text style/ }).click();
  80 |   await expect(page.getByRole("menuitemradio")).toHaveText([/Regular text/, /Heading 1/, /Heading 2/, /Heading 3/]);
  81 |   await page.keyboard.press("Escape");
  82 |   await expect(text).toBeFocused();
  83 | });
  84 | 
```
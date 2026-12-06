# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: block-selection.spec.ts >> blocks selected from the keyboard or a box in the margin move together by the handle, and delete together
- Location: e2e/block-selection.spec.ts:3:1

# Error details

```
Error: expect(locator).toHaveText(expected) failed

Locator: getByRole('region', { name: 'Notion' }).getByLabel('Page text').locator('[data-block-selected]')
Timeout: 5000ms
- Expected  - 4
+ Received  + 1

- Array [
-   "Write the one-pager",
-   "Ship the gallery",
- ]
+ Array []

Call log:
  - Expect "toHaveText" getByRole('region', { name: 'Notion' }).getByLabel('Page text').locator('[data-block-selected]') with timeout 5000ms
  - waiting for getByRole('region', { name: 'Notion' }).getByLabel('Page text').locator('[data-block-selected]')
    13 × locator resolved to 0 elements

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
                - tab "Notion" [selected] [ref=e93]
                - tab "Linear" [ref=e94]
                - tab "Slack" [ref=e95]
                - tab "Claude" [ref=e96]
                - tab "ChatGPT" [ref=e97]
              - generic [ref=e98]:
                - region "Notion" [ref=e100]:
                  - generic [ref=e101]:
                    - generic [aria-hidden] [ref=e102]:
                      - generic [ref=e103]: Atlas
                      - generic [ref=e104]: /
                      - generic [ref=e105]:
                        - generic [ref=e106]: 🚀
                        - text: Launch plan
                      - generic [ref=e107]:
                        - generic [ref=e108]: Edited just now
                        - generic [ref=e109]: Share
                    - generic [ref=e123]:
                      - generic [aria-hidden] [ref=e124]: 🚀
                      - heading "Launch plan" [level=1] [ref=e125]
                      - textbox "Page text" [active] [ref=e126]:
                        - paragraph [ref=e127]:
                          - text: Type
                          - code [ref=e128]: /
                          - text: "for blocks, or Markdown:"
                          - code [ref=e129]: "##"
                          - text: ","
                          - code [ref=e130]: "-"
                          - text: ","
                          - code [ref=e131]: "[]"
                          - text: ","
                          - code [ref=e132]: ">"
                          - text: ","
                          - code [ref=e133]: "```"
                          - text: . Select text for the toolbar.
                        - heading "This week" [level=3] [ref=e134]
                        - generic [ref=e135]:
                          - checkbox "Done" [checked] [ref=e136] [cursor=pointer]
                          - generic [ref=e137]: Write the one-pager
                        - generic [ref=e138]:
                          - checkbox "Done" [ref=e139] [cursor=pointer]
                          - generic [ref=e140]: Ship the gallery
                        - heading "Launch" [level=3] [ref=e141]
                        - paragraph [ref=e142]:
                          - text: Launch when the error rate stays under
                          - generic [ref=e144] [cursor=pointer]:
                            - math [ref=e146]:
                              - generic [ref=e148]:
                                - generic [ref=e149]: "0.1"
                                - generic [ref=e150]: "%"
                            - generic [ref=e152]: 0.1%
                          - text: for a day.
                        - paragraph [ref=e153]
                      - generic [ref=e156]:
                        - button "Add a block below" [ref=e157]
                        - button "Block options" [ref=e162]
                      - toolbar "Formatting" [ref=e175]:
                        - 'button "Turn into: To-do list" [ref=e176]':
                          - generic [ref=e183]: To-do list
                        - separator [ref=e188]
                        - group "Text style" [ref=e189]:
                          - button "Color" [ref=e190]:
                            - generic [aria-hidden] [ref=e191]: A
                          - button "Bold" [ref=e192]
                          - button "Italic" [ref=e198]
                          - button "Underline" [ref=e204]
                          - button "Clear format" [ref=e211]
                          - button "Link" [ref=e217]
                          - button "Strikethrough" [ref=e223]
                          - button "Code" [ref=e230]
                          - button "Equation" [disabled] [ref=e237]
                      - textbox [aria-hidden] [ref=e246]
                - generic [ref=e247]:
                  - generic [ref=e248]:
                    - tablist "File" [ref=e250]:
                      - tab "page-editor.tsx" [selected] [ref=e251]
                      - tab "scene.tsx" [ref=e253]
                      - tab "style.css" [ref=e255]
                    - button "Copy code" [ref=e257]
                  - generic [ref=e259]:
                    - code [ref=e263]: "\"use client\"; import { defineBlockIds } from \"@editor-components/block-ids\"; import { defineCodeBlockView, useCodeBlock } from \"@editor-components/code-block/react\"; import { cssVariablesTheme, defineCodeHighlights } from \"@editor-components/code-highlights\"; import { defineColumns } from \"@editor-components/columns\"; import { pierreLanguage } from \"@editor-components/code-highlights/languages\"; import { type Content, type Extension, union } from \"@editor-components/core\"; import { defineBasicExtension, definePlaceholder } from \"@editor-components/extensions\"; import { openLinkEditor } from \"@editor-components/extensions/link\"; import { defineEmoji } from \"@editor-components/emoji\"; import { defineMentions, type MentionsOptions } from \"@editor-components/mentions\"; import { defineMentionViews } from \"@editor-components/mentions/react\"; import { defineFind } from \"@editor-components/find\"; import { defineImage, type ImageOptions } from \"@editor-components/image\"; import { defineImageViews } from \"@editor-components/image/react\"; import { Editor } from \"@editor-components/react\"; import { defineMath } from \"@editor-components/math\"; import { defineMathViews } from \"@editor-components/math/react\"; import { defineTable } from \"@editor-components/table\"; import { defineTableOfContents, isHeading } from \"@editor-components/toc\"; import type { Node } from \"prosemirror-model\"; import type { EditorView } from \"prosemirror-view\"; import type { ReactNode } from \"react\"; import { BlockActionsButton, BlockHandle, type BlockMenuOptions } from \"@/components/ui/block-handle\"; import { EditorIcons } from \"@/components/ui/editor-icons\"; import { EditorTooltip } from \"@/components/ui/editor-tooltip\"; import { CodeLanguageMenu } from \"@/components/ui/code-language-menu\"; import { defineLastColorKey } from \"@/components/ui/color-menu\"; import { ColumnControls } from \"@/components/ui/column-controls\"; import { EmojiMenu } from \"@/components/ui/emoji-menu\"; import { FindBar, findHighlights } from \"@/components/ui/find-bar\"; import { ImageControls } from \"@/components/ui/image-controls\"; import { cn } from \"@/lib/utils\"; import { BubbleToolbar } from \"@/components/ui/formatting-toolbar\"; import { LinkPopover, type LinkSuggestion } from \"@/components/ui/link-popover\"; import { MathEditor } from \"@/components/ui/math-editor\"; import { type SlashItem, SlashMenu } from \"@/components/ui/slash-menu\"; import { defineTableOfContentsBlock } from \"@/components/ui/table-of-contents\"; import { TableControls } from \"@/components/ui/table-controls\"; export interface PageOptions { placeholder?: string; /** Options for `defineMentions`: whether a mention can be selected, what Backspace after one does. */ mentions?: MentionsOptions; /** Options for `defineImage`: where pasted, dropped and chosen image files are uploaded. */ images?: ImageOptions; /** Ids on every block, for links to a block (Copy link). Default true; false gives only headings ids, for the table of contents. */ blockIds?: boolean; } const headerIcon = \"inline-flex size-(--editor-code-header-height) items-center justify-center p-0\"; /** * A code block's header: its language, which opens the language menu, and Copy, Wrap and the * block's menu (⋯), shown while the block is hovered or focused. */ function CodeHeader() { const { label, editable, menuOpen, toggleMenu, copied, copy, wrap, toggleWrap, getPos } = useCodeBlock(); return ( <> <button type=\"button\" data-slot=\"code-language\" className=\"inline-flex items-center gap-1 whitespace-nowrap\" aria-label={`Language: ${label}`} aria-haspopup=\"dialog\" aria-expanded={menuOpen} aria-disabled={editable ? undefined : true} onMouseDown={(e) => e.preventDefault()} onClick={toggleMenu} > {label} <EditorIcons.chevronDown aria-hidden className=\"size-2.5\" /> </button> <span data-slot=\"code-actions\" className=\"flex\"> <EditorTooltip label={copied ? \"Copied\" : \"Copy code\"}> <button type=\"button\" data-slot=\"code-copy\" data-copied={copied ? \"\" : undefined} aria-label=\"Copy code\" className={headerIcon} onMouseDown={(e) => e.preventDefault()} onClick={copy} > {copied ? <EditorIcons.check aria-hidden className=\"size-4\" /> : <EditorIcons.copy aria-hidden className=\"size-4\" />} </button> </EditorTooltip> {editable && ( <> <EditorTooltip label=\"Wrap code\"> <button type=\"button\" data-slot=\"code-wrap\" aria-label=\"Wrap code\" aria-pressed={wrap} className={headerIcon} onMouseDown={(e) => e.preventDefault()} onClick={toggleWrap} > <EditorIcons.wrap aria-hidden className=\"size-4\" /> </button> </EditorTooltip> <BlockActionsButton getPos={getPos} className={headerIcon} /> </> )} </span> </> ); } /** * A page's extensions: every block, highlighted code with a language menu, tables, equations, * images, columns, a table of contents, find and replace, `:shortcode:` emoji, mentions and a placeholder; * ⌘⇧H applies the color picked last. The `/`, `@` and `:` menus add their own completions. */ export function definePage({ placeholder = \"Write, or type '/' for commands…\", mentions, images, blockIds = true }: PageOptions = {}) { return union( defineBasicExtension(), defineLastColorKey(), defineCodeBlockView({ Header: CodeHeader }), // Code colors are `--editor-code-*` variables, so a style restyles code with CSS. defineCodeHighlights({ highlights: () => import(\"@pierre/highlights\"), language: pierreLanguage, options: { theme: cssVariablesTheme } }), defineTable(), defineFind(), defineMath(), defineMathViews(), defineImage(images), defineImageViews(), defineColumns(), defineEmoji(), defineMentions(mentions), defineMentionViews(), // Each block's id, for links to it; at least each heading's, for the table of contents' links. defineBlockIds(blockIds ? {} : { types: isHeading }), defineTableOfContents(), defineTableOfContentsBlock(), definePlaceholder({ text: (block) => (block.type === \"heading\" ? `Heading ${block.attrs.level}` : placeholder) }), ); } const page = definePage(); /** The link popover's field, for the selection: a toolbar's Link button. */ export const openLink = (view: EditorView) => openLinkEditor()(view.state, view.dispatch, view); export interface PageEditorProps { defaultContent?: Content; /** Your own extensions instead of `definePage()`. Read once. */ extension?: Extension; onDocChange?: (doc: Node) => void; className?: string; /** The text's accessible name. */ label?: string; /** The toolbar over selected text, instead of `BubbleToolbar`'s default row: a `<BubbleToolbar>` of your own buttons. */ toolbar?: ReactNode; /** Your own `/` menu, instead of the basic blocks: `<SlashMenu items={…} />`; `null` for none, when another part opens one. */ slashMenu?: ReactNode; /** The `/` menu's blocks, for the default menu; `basicBlocks` when unset. */ slashItems?: SlashItem[]; /** What the host adds to each block's menu: its comment, suggestion, last edit and own actions. */ blockMenu?: BlockMenuOptions; /** Pages offered under the link field (⌘K), \"Recents\"; none when unset. */ linkSuggestions?: LinkSuggestion[]; /** More parts inside the editor: a mention menu, an `EmojiPickerButton`. */ children?: ReactNode; } /** * A page: the text, `/` and `:` menus, a toolbar over the selection, a handle beside each block (⌘/ * for its menu), the link at the cursor (⌘K), and find and replace (⌘F). */ export function PageEditor({ defaultContent, extension = page, onDocChange, className, label = \"Page text\", toolbar, slashMenu, slashItems, blockMenu, linkSuggestions, children, }: PageEditorProps) { return ( <Editor.Root extension={extension} defaultContent={defaultContent} onDocChange={onDocChange}> <Editor.Content className={cn(findHighlights, className)} aria-label={label} /> {slashMenu === undefined ? <SlashMenu items={slashItems} /> : slashMenu} <BlockHandle {...blockMenu} /> <EmojiMenu /> {toolbar ?? <BubbleToolbar onLink={openLink} />} <LinkPopover suggestions={linkSuggestions} /> <MathEditor /> <ImageControls /> <ColumnControls /> <CodeLanguageMenu /> <TableControls /> <FindBar /> {children} </Editor.Root> ); }"
                    - button "View Code" [ref=e265]
          - generic [ref=e266]:
            - heading [level=2] [ref=e267]:
              - text: Introduction
              - link "Link to this section" [ref=e268] [cursor=pointer]:
                - /url: "#introduction"
                - text: "#"
            - paragraph [ref=e269]: "Editor Components is a rich-text editor for React made of small parts: extensions that add nodes, marks and keys, headless React parts that render no styles, and styled components you copy into your project with the shadcn/ui CLI. The editor is ProseMirror's own state and view, so any ProseMirror command or plugin works with it."
            - paragraph [ref=e270]:
              - text: The packages are in prerelease (
              - code [ref=e271]: 1.0.0-alpha
              - text: ), and the API can change between alphas.
          - generic [ref=e272]:
            - heading [level=2] [ref=e273]:
              - text: Get started
              - link "Link to this section" [ref=e274] [cursor=pointer]:
                - /url: "#get-started"
                - text: "#"
            - paragraph [ref=e275]: "Add the page editor with the shadcn/ui CLI:"
            - generic [ref=e276]:
              - generic [ref=e277]:
                - tablist "Code" [ref=e279]:
                  - tab "pnpm" [ref=e280]
                  - tab "npm" [selected] [ref=e281]
                  - tab "yarn" [ref=e282]
                  - tab "bun" [ref=e283]
                - button "Copy code" [ref=e284]
              - code [ref=e287]: npx shadcn@latest add https://editor-components.brianhung.me/r/page-editor.json
            - paragraph [ref=e288]: "Then import the stylesheets into your CSS:"
            - figure "app/globals.css Copy code" [ref=e289]:
              - generic [ref=e290]:
                - generic [ref=e291]: app/globals.css
                - button "Copy code" [ref=e292]
              - code [ref=e295]: "@import \"tailwindcss\"; @import \"@editor-components/react/tokens.css\"; @import \"@editor-components/react/theme.css\"; @import \"@editor-components/react/shadcn.css\"; @import \"@editor-components/react/content.css\"; @import \"@editor-components/math/katex.css\";"
            - figure "app/page.tsx Copy code" [ref=e296]:
              - generic [ref=e297]:
                - generic [ref=e298]: app/page.tsx
                - button "Copy code" [ref=e299]
              - code [ref=e302]: "import { PageEditor } from \"@/components/page-editor\"; export default function Page() { return <PageEditor defaultContent=\"<h1>Launch plan</h1><p></p>\" />; }"
            - paragraph [ref=e303]:
              - link "Installation" [ref=e304] [cursor=pointer]:
                - /url: /docs/installation/
              - text: covers manual setup and the headless parts.
              - link "Styling" [ref=e305] [cursor=pointer]:
                - /url: /docs/styling/
              - text: covers plain CSS, Tailwind CSS and StyleX.
          - generic [ref=e306]:
            - heading [level=2] [ref=e307]:
              - text: Components
              - link "Link to this section" [ref=e308] [cursor=pointer]:
                - /url: "#components"
                - text: "#"
            - generic [ref=e309]:
              - link "Page Editor A document editor with a slash menu, a toolbar over the selection, block handles, tables, equations and code." [ref=e310] [cursor=pointer]:
                - /url: /docs/page-editor/
                - generic [ref=e312]:
                  - generic [ref=e313]: Page Editor
                  - generic [ref=e314]: A document editor with a slash menu, a toolbar over the selection, block handles, tables, equations and code.
              - link "Message Composer A message box. Enter sends, Shift+Enter breaks the line, and typing @, / or a colon opens a menu." [ref=e315] [cursor=pointer]:
                - /url: /docs/message-composer/
                - generic [ref=e317]:
                  - generic [ref=e318]: Message Composer
                  - generic [ref=e319]: A message box. Enter sends, Shift+Enter breaks the line, and typing @, / or a colon opens a menu.
              - link "Slash Menu A menu of blocks, opened by typing / and filtered as you type." [ref=e320] [cursor=pointer]:
                - /url: /docs/slash-menu/
                - generic [ref=e322]:
                  - generic [ref=e323]: Slash Menu
                  - generic [ref=e324]: A menu of blocks, opened by typing / and filtered as you type.
              - link "Mentions A menu of people, pages, issues, channels or anything else, opened by typing @. Picking one inserts a mention of it." [ref=e325] [cursor=pointer]:
                - /url: /docs/mention-menu/
                - generic [ref=e327]:
                  - generic [ref=e328]: Mentions
                  - generic [ref=e329]: A menu of people, pages, issues, channels or anything else, opened by typing @. Picking one inserts a mention of it.
              - link "Formatting Toolbar Buttons for bold, italic and the other marks, as a row or over the selected text." [ref=e330] [cursor=pointer]:
                - /url: /docs/formatting-toolbar/
                - generic [ref=e332]:
                  - generic [ref=e333]: Formatting Toolbar
                  - generic [ref=e334]: Buttons for bold, italic and the other marks, as a row or over the selected text.
              - link "Block Handle A handle beside the block under the pointer, to drag it or open its menu." [ref=e335] [cursor=pointer]:
                - /url: /docs/block-handle/
                - generic [ref=e337]:
                  - generic [ref=e338]: Block Handle
                  - generic [ref=e339]: A handle beside the block under the pointer, to drag it or open its menu.
              - link "Toggle Heading A heading whose blocks fold away under it." [ref=e340] [cursor=pointer]:
                - /url: /docs/toggle-heading/
                - generic [ref=e342]:
                  - generic [ref=e343]: Toggle Heading
                  - generic [ref=e344]: A heading whose blocks fold away under it.
              - link "Link Popover The link at the cursor, to open, copy, edit or remove." [ref=e345] [cursor=pointer]:
                - /url: /docs/link-popover/
                - generic [ref=e347]:
                  - generic [ref=e348]: Link Popover
                  - generic [ref=e349]: The link at the cursor, to open, copy, edit or remove.
              - link "Hover Preview A card when the pointer rests on a link or a mention, holding what you choose." [ref=e350] [cursor=pointer]:
                - /url: /docs/hover-preview/
                - generic [ref=e352]:
                  - generic [ref=e353]: Hover Preview
                  - generic [ref=e354]: A card when the pointer rests on a link or a mention, holding what you choose.
              - link "Table Tables with a menu for each row and column, and bars to add a line." [ref=e355] [cursor=pointer]:
                - /url: /docs/table/
                - generic [ref=e357]:
                  - generic [ref=e358]: Table
                  - generic [ref=e359]: Tables with a menu for each row and column, and bars to add a line.
              - link "Math Inline and block equations in TeX, rendered with KaTeX and edited in a popover." [ref=e360] [cursor=pointer]:
                - /url: /docs/math/
                - generic [ref=e362]:
                  - generic [ref=e363]: Math
                  - generic [ref=e364]: Inline and block equations in TeX, rendered with KaTeX and edited in a popover.
              - link "Image Images on their own line, with a caption, alignment and a width, and images in a line of text. Paste, drop or upload them." [ref=e365] [cursor=pointer]:
                - /url: /docs/image/
                - generic [ref=e367]:
                  - generic [ref=e368]: Image
                  - generic [ref=e369]: Images on their own line, with a caption, alignment and a width, and images in a line of text. Paste, drop or upload them.
              - link "Video Video files in the browser's own player, uploaded or linked, with a caption, alignment and a width. Links to video sites become embeds." [ref=e370] [cursor=pointer]:
                - /url: /docs/video/
                - generic [ref=e372]:
                  - generic [ref=e373]: Video
                  - generic [ref=e374]: Video files in the browser's own player, uploaded or linked, with a caption, alignment and a width. Links to video sites become embeds.
              - link "Embed Videos, designs, maps and songs from a pasted link, in sandboxed frames; links as bookmark cards." [ref=e375] [cursor=pointer]:
                - /url: /docs/embed/
                - generic [ref=e377]:
                  - generic [ref=e378]: Embed
                  - generic [ref=e379]: Videos, designs, maps and songs from a pasted link, in sandboxed frames; links as bookmark cards.
              - link "Columns Blocks side by side. Drop a block beside another, or start a row from the / menu, and drag the gap to set their widths." [ref=e380] [cursor=pointer]:
                - /url: /docs/columns/
                - generic [ref=e382]:
                  - generic [ref=e383]: Columns
                  - generic [ref=e384]: Blocks side by side. Drop a block beside another, or start a row from the / menu, and drag the gap to set their widths.
              - link "Table of Contents A block that lists the page's headings and an outline at its right edge, both drawn from the headings as they are." [ref=e385] [cursor=pointer]:
                - /url: /docs/table-of-contents/
                - generic [ref=e387]:
                  - generic [ref=e388]: Table of Contents
                  - generic [ref=e389]: A block that lists the page's headings and an outline at its right edge, both drawn from the headings as they are.
              - link "Code Block Code blocks with syntax highlighting, a language menu and Copy." [ref=e390] [cursor=pointer]:
                - /url: /docs/code-block/
                - generic [ref=e392]:
                  - generic [ref=e393]: Code Block
                  - generic [ref=e394]: Code blocks with syntax highlighting, a language menu and Copy.
              - link "Emoji Emoji by shortcode, from a menu or from a picker, stored as plain Unicode text." [ref=e395] [cursor=pointer]:
                - /url: /docs/emoji/
                - generic [ref=e397]:
                  - generic [ref=e398]: Emoji
                  - generic [ref=e399]: Emoji by shortcode, from a menu or from a picker, stored as plain Unicode text.
              - link "Find and Replace Find in the text with ⌘F, with options for case, whole words and regular expressions." [ref=e400] [cursor=pointer]:
                - /url: /docs/find/
                - generic [ref=e402]:
                  - generic [ref=e403]: Find and Replace
                  - generic [ref=e404]: Find in the text with ⌘F, with options for case, whole words and regular expressions.
          - generic [ref=e405]:
            - heading [level=2] [ref=e406]:
              - text: Packages
              - link "Link to this section" [ref=e407] [cursor=pointer]:
                - /url: "#packages"
                - text: "#"
            - paragraph [ref=e408]: Each feature is its own package; install only the ones you use.
            - table [ref=e411]:
              - rowgroup [ref=e412]:
                - row [ref=e413]:
                  - columnheader "Package" [ref=e414]
                  - columnheader "Contents" [ref=e415]
              - rowgroup [ref=e416]:
                - row [ref=e417]:
                  - cell [ref=e418]:
                    - code [ref=e420]: "@editor-components/core"
                  - cell [ref=e421]:
                    - text: Extensions,
                    - code [ref=e422]: union
                    - text: ", facets, commands and helpers. No UI."
                - row [ref=e423]:
                  - cell [ref=e424]:
                    - code [ref=e426]: "@editor-components/extensions"
                  - cell "Nodes, marks, keys and input rules, one extension per feature." [ref=e427]
                - row [ref=e428]:
                  - cell [ref=e429]:
                    - code [ref=e431]: "@editor-components/react"
                  - cell "Headless parts and hooks, and the tokens and stylesheets." [ref=e432]
                - row [ref=e433]:
                  - cell [ref=e434]:
                    - code [ref=e436]: "@editor-components/table"
                  - cell "Tables, and row and column controls for React." [ref=e437]
                - row [ref=e438]:
                  - cell [ref=e439]:
                    - code [ref=e441]: "@editor-components/math"
                  - cell "Inline and block equations, rendered with KaTeX." [ref=e442]
                - row [ref=e443]:
                  - cell [ref=e444]:
                    - code [ref=e446]: "@editor-components/media"
                  - 'cell "What image, video and embed blocks share: captions, resizing, alignment, a picker, uploads." [ref=e447]'
                - row [ref=e448]:
                  - cell [ref=e449]:
                    - code [ref=e451]: "@editor-components/image"
                  - cell "Image blocks with captions, resizing and alignment, and images in a line; paste, drop and upload." [ref=e452]
                - row [ref=e453]:
                  - cell [ref=e454]:
                    - code [ref=e456]: "@editor-components/video"
                  - cell "Video files in the browser's player, uploaded or linked." [ref=e457]
                - row [ref=e458]:
                  - cell [ref=e459]:
                    - code [ref=e461]: "@editor-components/hover-preview"
                  - cell "When to show a card for the link or mention under the pointer." [ref=e462]
                - row [ref=e463]:
                  - cell [ref=e464]:
                    - code [ref=e466]: "@editor-components/embed"
                  - cell "Embeds in sandboxed frames, and bookmark cards." [ref=e467]
                - row [ref=e468]:
                  - cell [ref=e469]:
                    - code [ref=e471]: "@editor-components/columns"
                  - cell "Blocks side by side, made by dropping a block beside another, with widths you drag." [ref=e472]
                - row [ref=e473]:
                  - cell [ref=e474]:
                    - code [ref=e476]: "@editor-components/code-block"
                  - 'cell "Code blocks: languages, indenting, a header with a language menu." [ref=e477]'
                - row [ref=e478]:
                  - cell [ref=e479]:
                    - code [ref=e481]: "@editor-components/code-highlights"
                  - cell "Syntax highlighting for code blocks." [ref=e482]
                - row [ref=e483]:
                  - cell [ref=e484]:
                    - code [ref=e486]: "@editor-components/mentions"
                  - cell "Mentions of people, pages, issues, channels and kinds of your own." [ref=e487]
                - row [ref=e488]:
                  - cell [ref=e489]:
                    - code [ref=e491]: "@editor-components/emoji"
                  - cell [ref=e492]:
                    - code [ref=e493]: ":shortcode:"
                    - text: emoji, a menu and a picker.
                - row [ref=e494]:
                  - cell [ref=e495]:
                    - code [ref=e497]: "@editor-components/find"
                  - cell "Find and replace." [ref=e498]
                - row [ref=e499]:
                  - cell [ref=e500]:
                    - code [ref=e502]: "@editor-components/autocomplete"
                  - cell "Completions from sources that answer now or later." [ref=e503]
                - row [ref=e504]:
                  - cell [ref=e505]:
                    - code [ref=e507]: "@editor-components/comments"
                  - cell "Comment anchors that map through every change." [ref=e508]
                - row [ref=e509]:
                  - cell [ref=e510]:
                    - code [ref=e512]: "@editor-components/review"
                  - cell "The changes between two documents, with accept and reject." [ref=e513]
                - row [ref=e514]:
                  - cell [ref=e515]:
                    - code [ref=e517]: "@editor-components/block-ids"
                  - cell "Stable ids on blocks." [ref=e518]
      - complementary [ref=e519]:
        - navigation "On this page" [ref=e521]:
          - link "On this page" [ref=e522] [cursor=pointer]:
            - /url: "#"
          - list [ref=e524]:
            - listitem [ref=e525]:
              - link "Introduction" [ref=e526] [cursor=pointer]:
                - /url: "#introduction"
            - listitem [ref=e527]:
              - link "Get started" [ref=e528] [cursor=pointer]:
                - /url: "#get-started"
            - listitem [ref=e529]:
              - link "Components" [ref=e530] [cursor=pointer]:
                - /url: "#components"
            - listitem [ref=e531]:
              - link "Packages" [ref=e532] [cursor=pointer]:
                - /url: "#packages"
    - contentinfo [ref=e533]:
      - text: Built on
      - link "ProseMirror" [ref=e534] [cursor=pointer]:
        - /url: https://prosemirror.net
      - text: . MIT License.
  - alert [ref=e535]
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("blocks selected from the keyboard or a box in the margin move together by the handle, and delete together", async ({ page }) => {
  4  |   await page.setViewportSize({ width: 1280, height: 1400 });
  5  |   await page.goto("/");
  6  |   const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  7  |   const blocks = text.locator(":scope > *");
  8  |   const selected = text.locator("[data-block-selected]");
  9  |   const texts = () => blocks.evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  10 |   // A paragraph, "This week", two to-dos, "Launch", …
  11 |   const [, week, first, second, launch] = await texts();
  12 | 
  13 |   // Escape selects the block with the cursor, Shift-↓ takes in the next.
  14 |   await text.getByText(first!).click();
  15 |   await page.keyboard.press("Escape");
  16 |   await page.keyboard.press("Shift+ArrowDown");
> 17 |   await expect(selected).toHaveText([first!, second!]);
     |                          ^ Error: expect(locator).toHaveText(expected) failed
  18 | 
  19 |   // Dragged by either one's handle, both land below "Launch".
  20 |   const handle = page.getByRole("button", { name: "Block options" });
  21 |   const box = (await blocks.nth(3).boundingBox())!;
  22 |   await page.mouse.move(box.x + 30, box.y + 8);
  23 |   await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
  24 |   const grip = (await handle.boundingBox())!;
  25 |   await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  26 |   await page.mouse.down();
  27 |   const target = (await blocks.nth(4).boundingBox())!;
  28 |   await page.mouse.move(target.x + 60, target.y + target.height - 2, { steps: 10 });
  29 |   await page.mouse.up();
  30 |   await expect.poll(async () => (await texts()).slice(1, 5)).toEqual([week, launch, first, second]);
  31 | 
  32 |   // A box dragged from the right margin across the first two blocks selects them; Backspace deletes them.
  33 |   await page.mouse.click(10, 10);
  34 |   const top = (await blocks.nth(0).boundingBox())!;
  35 |   const next = (await blocks.nth(1).boundingBox())!;
  36 |   await page.mouse.move(top.x + top.width + 40, top.y + 4);
  37 |   await page.mouse.down();
  38 |   await page.mouse.move(top.x + top.width - 40, next.y + 10, { steps: 8 });
  39 |   await page.mouse.up();
  40 |   await expect(selected).toHaveCount(2);
  41 |   await page.keyboard.press("Backspace");
  42 |   await expect.poll(async () => (await texts())[0]).toBe(launch);
  43 | });
  44 | 
```
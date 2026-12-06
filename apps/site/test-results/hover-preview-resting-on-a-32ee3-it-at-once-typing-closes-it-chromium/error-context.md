# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: hover-preview.spec.ts >> resting on a page mention loads a small read-only copy of the page under it; moving onto the card keeps it; a link switches it at once; typing closes it
- Location: e2e/hover-preview.spec.ts:3:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('[data-base-ui-portal]').getByRole('img', { name: '🗺️ Roadmap' }).locator('[contenteditable=false] h2').filter({ hasText: 'This quarter' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" locator('[data-base-ui-portal]').getByRole('img', { name: '🗺️ Roadmap' }).locator('[contenteditable=false] h2').filter({ hasText: 'This quarter' }) with timeout 5000ms
  - waiting for locator('[data-base-ui-portal]').getByRole('img', { name: '🗺️ Roadmap' }).locator('[contenteditable=false] h2').filter({ hasText: 'This quarter' })

```

```yaml
- banner:
  - navigation "Main":
    - link "Docs":
      - /url: /
    - link "Gallery":
      - /url: /gallery/
    - link "Examples":
      - /url: /examples/
  - link "GitHub":
    - /url: https://github.com/BrianHung/editor
  - link "npm":
    - /url: https://www.npmjs.com/package/@editor-components/react
  - button "Switch to dark theme"
- complementary:
  - navigation "Docs":
    - paragraph: Sections
    - list:
      - listitem:
        - link "Introduction":
          - /url: /
      - listitem:
        - link "Installation":
          - /url: /docs/installation/
      - listitem:
        - link "Styling":
          - /url: /docs/styling/
      - listitem:
        - link "Extensions":
          - /url: /docs/extensions/
      - listitem:
        - link "Use with ProseMirror":
          - /url: /docs/prosemirror/
      - listitem:
        - link "Registry":
          - /url: /docs/registry/
    - paragraph: Components
    - list:
      - listitem:
        - link "Page Editor":
          - /url: /docs/page-editor/
      - listitem:
        - link "Message Composer":
          - /url: /docs/message-composer/
      - listitem:
        - link "Slash Menu":
          - /url: /docs/slash-menu/
      - listitem:
        - link "Mentions":
          - /url: /docs/mention-menu/
      - listitem:
        - link "Formatting Toolbar":
          - /url: /docs/formatting-toolbar/
      - listitem:
        - link "Block Handle":
          - /url: /docs/block-handle/
      - listitem:
        - link "Toggle Heading":
          - /url: /docs/toggle-heading/
      - listitem:
        - link "Link Popover":
          - /url: /docs/link-popover/
      - listitem:
        - link "Hover Preview":
          - /url: /docs/hover-preview/
      - listitem:
        - link "Table":
          - /url: /docs/table/
      - listitem:
        - link "Math":
          - /url: /docs/math/
      - listitem:
        - link "Image":
          - /url: /docs/image/
      - listitem:
        - link "Video":
          - /url: /docs/video/
      - listitem:
        - link "Embed":
          - /url: /docs/embed/
      - listitem:
        - link "Columns":
          - /url: /docs/columns/
      - listitem:
        - link "Table of Contents":
          - /url: /docs/table-of-contents/
      - listitem:
        - link "Code Block":
          - /url: /docs/code-block/
      - listitem:
        - link "Emoji":
          - /url: /docs/emoji/
      - listitem:
        - link "Find and Replace":
          - /url: /docs/find/
    - paragraph: Examples
    - list:
      - listitem:
        - link "Message box":
          - /url: /examples/message-box/
- main:
  - heading "Hover Preview" [level=1]
  - group:
    - button "Copy Page":
      - img
      - text: Copy Page
    - button "More page options":
      - img
  - 'link "Previous: Link Popover"':
    - /url: /docs/link-popover/
    - img
  - 'link "Next: Table"':
    - /url: /docs/table/
    - img
  - paragraph: A card when the pointer rests on a link or a mention, holding what you choose.
  - textbox "Hover preview demo":
    - paragraph:
      - text: Rest the pointer on Roadmap, on @Ada Lovelace, or on
      - link "this link":
        - /url: https://prosemirror.net
      - text: .
  - button "Copy code":
    - img
  - code: "import { union } from \"@editor-components/core\"; import { defineBasicExtension } from \"@editor-components/extensions\"; import { defineMentions } from \"@editor-components/mentions\"; import { defineMentionViews } from \"@editor-components/mentions/react\"; import { Editor } from \"@editor-components/react\"; import { HoverPreview, type PreviewTarget } from \"@/components/ui/hover-preview\"; const extension = union(defineBasicExtension(), defineMentions(), defineMentionViews()); const content = ` <p>Rest the pointer on <span data-mention data-kind=\"page\" data-id=\"roadmap\" data-icon=\"🗺️\">Roadmap</span>, on <span data-mention data-kind=\"person\" data-id=\"ada\">Ada Lovelace</span>, or on <a href=\"https://prosemirror.net\">this link</a>.</p> `; // Your app looks these up: a page from its store, a person from the directory. const pages: Record<string, { title: string; text: string }> = { roadmap: { title: \"🗺️ Roadmap\", text: \"What ships this quarter, and what waits for the next one.\" }, }; const people: Record<string, { name: string; role: string }> = { ada: { name: \"Ada Lovelace\", role: \"Engineering\" } }; async function preview(target: PreviewTarget) { if (target.kind === \"link\") return <p className=\"truncate text-editor-menu-muted\">{target.href}</p>; await new Promise((resolve) => setTimeout(resolve, 300)); const page = target.mentionKind === \"page\" ? pages[target.id] : undefined; if (page) { return ( <> <p className=\"font-medium\">{page.title}</p> <p className=\"mt-1 text-editor-menu-muted\">{page.text}</p> </> ); } const person = people[target.id]; return person ? ( <> <p className=\"font-medium\">{person.name}</p> <p className=\"text-editor-menu-muted\">{person.role}</p> </> ) : null; } export function HoverPreviewDemo() { return ( <Editor.Root extension={extension} defaultContent={content}> <Editor.Content aria-label=\"Hover preview demo\" className=\"w-full max-w-xl\" /> <HoverPreview>{preview}</HoverPreview> </Editor.Root> ); }"
  - button "View Code"
  - heading "InstallationLink to this section" [level=2]:
    - text: Installation
    - link "Link to this section":
      - /url: "#installation"
      - text: "#"
  - tablist "Installation":
    - tab "Command" [selected]
    - tab "Manual"
    - tab "Headless"
  - tablist "Code":
    - tab "pnpm"
    - tab "npm" [selected]
    - tab "yarn"
    - tab "bun"
  - button "Copy code":
    - img
  - code: npx shadcn@latest add https://editor-components.brianhung.me/r/hover-preview.json
  - paragraph:
    - text: Set up the stylesheets once, as in
    - link "Installation":
      - /url: /docs/installation/
    - text: .
  - heading "UsageLink to this section" [level=2]:
    - text: Usage
    - link "Link to this section":
      - /url: "#usage"
      - text: "#"
  - figure "tsx Copy code":
    - text: tsx
    - button "Copy code":
      - img
    - code: "import { HoverPreview } from \"@/components/ui/hover-preview\";"
  - figure "tsx Copy code":
    - text: tsx
    - button "Copy code":
      - img
    - code: "<Editor.Root extension={extension}> <Editor.Content /> <HoverPreview> {async (target) => target.kind === \"mention\" ? <PageCard page={await getPage(target.id)} /> : <LinkCard href={target.href} /> } </HoverPreview> </Editor.Root>"
  - paragraph: The card opens after the pointer rests for half a second, and moving to another link or mention while it shows switches at once. It stays while the pointer is on it, and closes on Escape or when typing starts. Screens without hover get no card.
  - paragraph:
    - text: A mention gives its
    - code: id
    - text: ","
    - code: mentionKind
    - text: and
    - code: label
    - text: ; a link gives its
    - code: href
    - text: and
    - code: text
    - text: . Return a promise to load, and
    - code: fallback
    - text: shows until it settles. Return null for no card.
  - heading "API ReferenceLink to this section" [level=2]:
    - text: API Reference
    - link "Link to this section":
      - /url: "#api-reference"
      - text: "#"
  - heading "HoverPreviewLink to this section" [level=3]:
    - text: HoverPreview
    - link "Link to this section":
      - /url: "#hoverpreview"
      - text: "#"
  - table:
    - rowgroup:
      - row "Prop Type Default":
        - columnheader "Prop"
        - columnheader "Type"
        - columnheader "Default"
    - rowgroup:
      - 'row "children (target: PreviewTarget) => ReactNode | Promise<ReactNode> —"':
        - cell "children"
        - 'cell "(target: PreviewTarget) => ReactNode | Promise<ReactNode>"'
        - cell "—"
      - row "What the card holds for a link (href, text) or a mention (id, mentionKind, label). Null for no card.":
        - cell "What the card holds for a link (href, text) or a mention (id, mentionKind, label). Null for no card.":
          - text: What the card holds for a link (
          - code: href
          - text: ","
          - code: text
          - text: ) or a mention (
          - code: id
          - text: ","
          - code: mentionKind
          - text: ","
          - code: label
          - text: ). Null for no card.
      - row "fallback ReactNode —":
        - cell "fallback"
        - cell "ReactNode"
        - cell "—"
      - row "Shown while a promise from children is loading.":
        - cell "Shown while a promise from children is loading.":
          - text: Shown while a promise from
          - code: children
          - text: is loading.
      - row "delay number 500":
        - cell "delay"
        - cell "number"
        - cell "500":
          - code: "500"
      - row "How long the pointer rests before the card opens, in ms.":
        - cell "How long the pointer rests before the card opens, in ms."
      - row "closeDelay number 150":
        - cell "closeDelay"
        - cell "number"
        - cell "150":
          - code: "150"
      - row "How long the pointer may be off the link and the card before it closes, in ms.":
        - cell "How long the pointer may be off the link and the card before it closes, in ms."
      - row "className string —":
        - cell "className"
        - cell "string"
        - cell "—"
      - row "Classes for the card.":
        - cell "Classes for the card."
- complementary:
  - navigation "On this page":
    - link "On this page":
      - /url: "#"
    - list:
      - listitem:
        - link "Installation":
          - /url: "#installation"
      - listitem:
        - link "Usage":
          - /url: "#usage"
      - listitem:
        - link "API Reference":
          - /url: "#api-reference"
      - listitem:
        - link "HoverPreview":
          - /url: "#hoverpreview"
- contentinfo:
  - text: Built on
  - link "ProseMirror":
    - /url: https://prosemirror.net
  - text: . MIT License.
- alert
- paragraph: 🗺️ Roadmap
- paragraph: What ships this quarter, and what waits for the next one.
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("resting on a page mention loads a small read-only copy of the page under it; moving onto the card keeps it; a link switches it at once; typing closes it", async ({
  4  |   page,
  5  | }) => {
  6  |   await page.goto("/docs/hover-preview/");
  7  |   const text = page.getByLabel("Hover preview demo");
  8  |   // The card is in Base UI's portal; the page's own copy of the demo's code is not.
  9  |   const card = page.locator("[data-base-ui-portal]");
  10 |   const mention = text.locator("[data-mention][data-id=roadmap]");
  11 |   await mention.hover();
  12 |   await expect(card.getByText("What ships this quarter")).toBeVisible();
  13 |   const under = (await mention.boundingBox())!;
  14 |   expect((await card.getByText("What ships this quarter").boundingBox())!.y).toBeGreaterThan(under.y + under.height);
  15 | 
  16 |   // The page's own blocks, drawn by a read-only editor.
  17 |   const preview = card.getByRole("img", { name: "🗺️ Roadmap" });
> 18 |   await expect(preview.locator("[contenteditable=false] h2", { hasText: "This quarter" })).toBeVisible();
     |                                                                                            ^ Error: expect(locator).toBeVisible() failed
  19 |   await preview.hover();
  20 |   await page.waitForTimeout(300);
  21 |   await expect(card.getByText("What ships this quarter")).toBeVisible();
  22 | 
  23 |   await text.getByRole("link", { name: "this link" }).hover();
  24 |   await expect(card.getByText("https://prosemirror.net")).toBeVisible();
  25 |   await expect(card.getByText("What ships this quarter")).toBeHidden();
  26 | 
  27 |   await text.click();
  28 |   await page.keyboard.type("x");
  29 |   await expect(card.getByText("https://prosemirror.net")).toBeHidden();
  30 | });
  31 | 
```
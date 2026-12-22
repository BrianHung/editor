"use client";

import { codeBlock } from "@editor-components/code-block";
import { union } from "@editor-components/core";
import { page, PageEditor } from "@/components/page-editor";
import { BlockHandle } from "@/components/ui/block-handle";
import type { BlockLooks } from "@/components/ui/block-types";
import { EditorMenuSeparator } from "@/components/ui/editor-menu";
import { BlockItem, BlockMenu, BubbleToolbar, HighlightButton, LinkButton, MarkButtons, MarkItem, ToolbarMenu } from "@/components/ui/formatting-toolbar";
import { openLink, ToolbarLinkField } from "@/components/ui/link-popover";
import { SlashMenu } from "@/components/ui/slash-menu";
import { StylePortal } from "@/components/ui/style-portal";

const DESCRIPTION =
  "<p>The editor menus should open where the caret is.</p><ul><li><p>Slash menu</p></li><li><p>Mentions, with <code>@</code></p></li></ul><p></p>";

const description = union(
  // A quote goes on line by line until an empty one; ``` and a space start a code block in plain text;
  // Backspace leaves a heading that opens the description one. Blocks aren't selected as blocks.
  page({
    blockSelection: false,
    blockquote: { trigger: ">", enter: "continue" },
    blockKeys: { keepFirstHeading: true },
    codeBlock: { defaultLanguage: "", fenceOn: "space" },
  }),
  // Enter on two blank lines at a code block's end leaves it.
  codeBlock.leaveOnTripleEnter(),
);

/** Text and headings 1 to 3, under "Aa". */
const TEXT = ["text", "heading-1", "heading-2", "heading-3"];
const TEXT_LOOKS: BlockLooks = { text: { label: "Regular text" } };

/** The toolbar centred above the selection; Link turns it into the address's field. */
function Toolbar() {
  return (
    <BubbleToolbar placement="above">
      <ToolbarLinkField placeholder="Enter link URL">
        <BlockMenu label="Text style" ids={TEXT} looks={TEXT_LOOKS} shortcuts trigger={() => <span className="px-0.5 text-[13px]">Aa</span>} />
        <MarkButtons marks={["strong", "em", "code"]} />
        <HighlightButton />
        <LinkButton onLink={openLink} />
        <ToolbarMenu>
          <MarkItem mark="underline" />
          <MarkItem mark="strike" />
          <EditorMenuSeparator />
          <BlockItem id="quote" />
          <BlockItem id="code" label="Code block" />
          <BlockItem id="toggle-list" label="Collapsible section" />
        </ToolbarMenu>
      </ToolbarLinkField>
    </BubbleToolbar>
  );
}

/** Step 3: a toolbar above selected text, its link a field in place of its buttons. */
export function LinearIssueStep3() {
  return (
    <StylePortal style="linear">
      <div data-style="linear" className="style-linear w-full max-w-[596px] font-editor text-(--editor-foreground) text-[15px] leading-6">
        <h1 className="mb-6 font-semibold text-[24px]">Menus open at the caret</h1>
        <PageEditor.Root defaultContent={DESCRIPTION} extension={description}>
          <PageEditor.Content aria-label="Issue description" />
          <SlashMenu />
          <BlockHandle />
          <Toolbar />
          <PageEditor.Controls mediaBreakout={false} />
        </PageEditor.Root>
      </div>
    </StylePortal>
  );
}

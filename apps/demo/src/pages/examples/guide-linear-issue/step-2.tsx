"use client";

import { codeBlock } from "@editor-components/code-block";
import { union } from "@editor-components/core";
import { page, PageEditor } from "@/components/page-editor";
import { BlockHandle } from "@/components/ui/block-handle";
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

/** Step 2: `/` and the handle's + insert blocks; ⋮⋮ drags one. */
export function LinearIssueStep2() {
  return (
    <StylePortal style="linear">
      <div data-style="linear" className="style-linear w-full max-w-[596px] font-editor text-(--editor-foreground) text-[15px] leading-6">
        <h1 className="mb-6 font-semibold text-[24px]">Menus open at the caret</h1>
        <PageEditor.Root defaultContent={DESCRIPTION} extension={description}>
          <PageEditor.Content aria-label="Issue description" />
          <SlashMenu />
          <BlockHandle />
        </PageEditor.Root>
      </div>
    </StylePortal>
  );
}

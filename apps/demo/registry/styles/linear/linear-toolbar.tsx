// linear's copy of registry/blocks/linear-issue/linear-toolbar.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
import { keymap, Prec } from "@editor-components/core";
import type { ComponentProps } from "react";
import { codeBlock } from "@editor-components/code-block";
import { blockquote } from "@editor-components/extensions/blockquote";
import { checklist } from "@editor-components/extensions/checklist";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { list } from "@editor-components/extensions/list";
import { type BlockLooks, listTypes } from "@/components/ui/block-types";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenuSeparator } from "@/registry/styles/linear/editor-menu";
import { BlockItem, BlockMenu, BubbleToolbar, HighlightButton, LinkButton, MarkButtons, MarkItem, ToolbarMenu } from "@/registry/styles/linear/formatting-toolbar";
import { openLink, ToolbarLinkField } from "@/registry/styles/linear/link-popover";

/** Linear's keys, where they differ from the basic set's. Commands the schema lacks do nothing. */
export const linearKeys = Prec.high(
  keymap.of({
    "Mod-Shift-9": list.toggleOrdered,
    "Mod-Shift-7": checklist.set,
    "Alt-Shift-.": blockquote.toggle,
    "Mod-Shift-\\": codeBlock.set,
    "Mod-Shift--": horizontalRule.insert,
  }),
);

/** Text and headings 1 to 3, Linear's, in its words, each in its heading's size, with no icons. */
const TEXT = ["text", "heading-1", "heading-2", "heading-3"];
const TEXT_LOOKS: BlockLooks = {
  text: { label: "Regular text", icon: undefined },
  ...Object.fromEntries(
    [1, 2, 3].map((level) => [
      `heading-${level}`,
      {
        content: <span className={`font-semibold leading-5 ${["", "text-[15px]", "text-[14px]", "text-[13px]"][level]}`}>{`Heading ${level}`}</span>,
        icon: undefined,
      },
    ]),
  ),
};

const LIST_LOOKS: BlockLooks = { "bulleted-list": { label: "List" }, "to-do-list": { label: "Checklist" } };

/**
 * The toolbar centred over selected text, as Linear's is: text style and lists, bold, italic, code,
 * highlight and link, and the rest under "…". Link turns the toolbar into the address's field.
 */
export function LinearToolbar(props: Omit<ComponentProps<typeof BubbleToolbar>, "children" | "placement">) {
  return (
    <BubbleToolbar placement="above" {...props}>
      <ToolbarLinkField placeholder="Enter link URL">
        <BlockMenu label="Text style" ids={TEXT} looks={TEXT_LOOKS} shortcuts trigger={() => <span className="px-0.5 text-[13px]">Aa</span>} />
        <BlockMenu
          label="List"
          ids={listTypes}
          looks={LIST_LOOKS}
          trigger={(current) => (current?.icon ? <current.icon className="size-4" /> : <EditorIcons.bulletList className="size-4" />)}
        />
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
          <BlockItem id="callout" />
        </ToolbarMenu>
      </ToolbarLinkField>
    </BubbleToolbar>
  );
}

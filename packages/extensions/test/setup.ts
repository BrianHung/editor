import { type Extension, nodeSpecs, union } from "@editor-components/core";
import { markdownRule } from "@editor-components/markdown/rules";
import type { NodeSpec } from "prosemirror-model";
import { baseKeymap } from "../src/base-keymap";
import { blockActions } from "../src/block-actions";
import { blockKeys } from "../src/block-keys";
import { blockquote } from "../src/blockquote";
import { blockType, setBlockTypeKeepingAttrs, turnInto } from "../src/block-types";
import { bold } from "../src/bold";
import { checklist } from "../src/checklist";
import { clickBelow } from "../src/click-below";
import { clipboard } from "../src/clipboard";
import { code } from "../src/code";
import { collapsibleHeading } from "../src/collapsible-heading";
import { collapsibleList } from "../src/collapsible-list";
import { color } from "../src/color";
import { compositionSpan } from "../src/composition-span";
import { doc } from "../src/doc";
import { dropIndicator } from "../src/drop-indicator";
import { flatList } from "../src/flat-list";
import { gapCursor } from "../src/gap-cursor";
import { hardBreak } from "../src/hard-break";
import { heading } from "../src/heading";
import { history } from "../src/history";
import { horizontalRule } from "../src/horizontal-rule";
import { inactiveSelection } from "../src/inactive-selection";
import { italic } from "../src/italic";
import { link } from "../src/link";
import { list } from "../src/list";
import { paragraph } from "../src/paragraph";
import { selectionSync } from "../src/selection-sync";
import { strike } from "../src/strike";
import { subscript } from "../src/subscript";
import { superscript } from "../src/superscript";
import { underline } from "../src/underline";

const codeSpecs = {
  code_block: {
    attrs: { language: { default: "" } },
    content: "text*",
    marks: "",
    group: "block",
    code: true,
    defining: true,
    parseDOM: [{ tag: "pre", preserveWhitespace: "full", getAttrs: (dom) => ({ language: dom.getAttribute("data-language") ?? "" }) }],
    toDOM: (node) => ["pre", node.attrs.language ? { "data-language": node.attrs.language } : {}, ["code", 0]],
  },
} satisfies Record<string, NodeSpec>;

/**
 * A code block as these features see one: a `code` node, a kind of block to turn into, and a
 * fence in Markdown. Code-block's own behaviour (its keys, paste, captions) is tested in its package.
 */
export function codeLines(): Extension {
  return union(
    nodeSpecs.of(codeSpecs),
    blockType.of({
      id: "code",
      title: "Code",
      group: "block",
      markdown: "```",
      node: "code_block",
      turnInto: turnInto(setBlockTypeKeepingAttrs("code_block")),
    }),
    markdownRule.of({
      nodes: {
        code_block: (state, node) => {
          state.write(`\`\`\`${node.attrs.language}\n`);
          state.text(node.textContent, false);
          state.write("\n```");
          state.closeBlock(node);
        },
      },
      tokens: {
        fence: { block: "code_block", getAttrs: (token) => ({ language: token.info.trim() }), noCloseToken: true },
        code_block: { block: "code_block", noCloseToken: true },
      },
    }),
  );
}

/*
 * The editor these tests run: basic's setup, in its order, made of this package's own features and
 * `codeLines` where basic has the code block. The code block and the table are packages above this
 * one, so tests that need them beside these features are in the repo's test/ folder.
 */

/** Basic's setup with `codeLines` for the code block: nested lists, or with `lists: "flat"`, one `list` node per item of any kind. */
export function pageSetup({ lists = "nested" }: { lists?: "nested" | "flat" } = {}): Extension {
  return union(
    doc(),
    paragraph(),
    heading(),
    lists === "flat" ? flatList() : union(list(), collapsibleList(), checklist()),
    collapsibleHeading(),
    blockquote({ trigger: '"' }),
    codeLines(),
    horizontalRule(),
    hardBreak(),
    bold(),
    italic(),
    underline(),
    strike(),
    code(),
    subscript(),
    superscript(),
    color(),
    link(),
    clipboard(),
    history(),
    selectionSync(),
    blockKeys(),
    blockActions(),
    inactiveSelection(),
    compositionSpan(),
    gapCursor(),
    dropIndicator(),
    clickBelow(),
    baseKeymap(),
  );
}

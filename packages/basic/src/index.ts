import { type CodeBlockOptions, codeBlock } from "@editor-components/code-block";
import type { Extension } from "@editor-components/core";
import { baseKeymap } from "@editor-components/extensions/base-keymap";
import { blockActions } from "@editor-components/extensions/block-actions";
import { type BlockKeysOptions, blockKeys } from "@editor-components/extensions/block-keys";
import { type BlockquoteOptions, blockquote } from "@editor-components/extensions/blockquote";
import { type BoldOptions, bold } from "@editor-components/extensions/bold";
import { checklist } from "@editor-components/extensions/checklist";
import { type ClickBelowOptions, clickBelow } from "@editor-components/extensions/click-below";
import { type ClipboardOptions, clipboard } from "@editor-components/extensions/clipboard";
import { code } from "@editor-components/extensions/code";
import { collapsibleHeading } from "@editor-components/extensions/collapsible-heading";
import { type CollapsibleListOptions, collapsibleList } from "@editor-components/extensions/collapsible-list";
import { type ColorOptions, color } from "@editor-components/extensions/color";
import { compositionSpan } from "@editor-components/extensions/composition-span";
import { doc } from "@editor-components/extensions/doc";
import { dropIndicator } from "@editor-components/extensions/drop-indicator";
import { type FlatListOptions, flatList } from "@editor-components/extensions/flat-list";
import { gapCursor } from "@editor-components/extensions/gap-cursor";
import { hardBreak } from "@editor-components/extensions/hard-break";
import { type HeadingOptions, heading } from "@editor-components/extensions/heading";
import { type HistoryOptions, history } from "@editor-components/extensions/history";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { inactiveSelection } from "@editor-components/extensions/inactive-selection";
import { type ItalicOptions, italic } from "@editor-components/extensions/italic";
import { type LinkOptions, link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { type PlaceholderOptions, placeholder } from "@editor-components/extensions/placeholder";
import { selectionSync } from "@editor-components/extensions/selection-sync";
import { strike } from "@editor-components/extensions/strike";
import { subscript } from "@editor-components/extensions/subscript";
import { superscript } from "@editor-components/extensions/superscript";
import { underline } from "@editor-components/extensions/underline";

/**
 * The features of `basicSetup`, each by its extension's name: its options, or `false` to leave it
 * out. A feature with no options takes only `false`. Leaving out a node other features use (`doc`,
 * `paragraph`) needs a replacement for it beside the setup.
 */
export interface BasicSetupOptions {
  /** The document node (`doc`). */
  doc?: false | undefined;
  /** Paragraphs (`paragraph`). */
  paragraph?: false | undefined;
  /** Headings (`heading`): `{ levels: 3 }` offers three levels. */
  heading?: HeadingOptions | false | undefined;
  /** Nested bulleted and numbered lists (`list`). */
  list?: false | undefined;
  /** Toggle lists (`collapsibleList`), left out with `list`. Its `trigger` is `> `, or none when `> ` makes a quote. */
  collapsibleList?: CollapsibleListOptions | false | undefined;
  /** To-do lists (`checklist`). */
  checklist?: false | undefined;
  /**
   * Flat lists in place of the nested ones (`flatList`): one `list` node per item, of any kind, holding
   * any blocks. Off by default; `true` or its options replace `list`, `collapsibleList` and `checklist`.
   */
  flatList?: FlatListOptions | boolean | undefined;
  /** Toggle headings (`collapsibleHeading`), at the levels `heading` offers, left out with it. */
  collapsibleHeading?: false | undefined;
  /** Quotes (`blockquote`): `" ` makes one here, so `> ` can make a toggle list. */
  blockquote?: BlockquoteOptions | false | undefined;
  /** Code blocks (`codeBlock`). */
  codeBlock?: CodeBlockOptions | false | undefined;
  /** Dividers (`horizontalRule`). */
  horizontalRule?: false | undefined;
  /** Line breaks, Shift+Enter (`hardBreak`). */
  hardBreak?: false | undefined;
  /** Bold (`bold`). */
  bold?: BoldOptions | false | undefined;
  /** Italic (`italic`). */
  italic?: ItalicOptions | false | undefined;
  /** Underline (`underline`). */
  underline?: false | undefined;
  /** Strikethrough (`strike`). */
  strike?: false | undefined;
  /** Inline code (`code`). */
  code?: false | undefined;
  /** Subscript (`subscript`). */
  subscript?: false | undefined;
  /** Superscript (`superscript`). */
  superscript?: false | undefined;
  /** Text and background colors (`color`). */
  color?: ColorOptions | false | undefined;
  /** Links (`link`). */
  link?: LinkOptions | false | undefined;
  /** Copy and paste with word processors' and other editors' HTML (`clipboard`). */
  clipboard?: ClipboardOptions | false | undefined;
  /** Undo and redo (`history`). */
  history?: HistoryOptions | false | undefined;
  /** The selection kept where the text moved, after an edit elsewhere (`selectionSync`). */
  selectionSync?: false | undefined;
  /** The keys that split, join and nest blocks (`blockKeys`). */
  blockKeys?: BlockKeysOptions | false | undefined;
  /** Moving and duplicating blocks by key (`blockActions`). */
  blockActions?: false | undefined;
  /** The selection drawn while the editor has no focus (`inactiveSelection`). */
  inactiveSelection?: false | undefined;
  /** Input methods' text kept in one span while it is composed (`compositionSpan`). */
  compositionSpan?: false | undefined;
  /** The cursor between blocks a caret can't go in (`gapCursor`). */
  gapCursor?: false | undefined;
  /** The line drawn where a dragged block will drop (`dropIndicator`). */
  dropIndicator?: false | undefined;
  /** A click below the last block starts a new one (`clickBelow`). */
  clickBelow?: ClickBelowOptions | false | undefined;
  /** ProseMirror's own keys, after every other feature's (`baseKeymap`). */
  baseKeymap?: false | undefined;
  /** Text in an empty block (`placeholder`): the text, or its options. Off by default. */
  placeholder?: string | PlaceholderOptions | undefined;
}

/** The features each is built on, which it holds the nodes of: left out with them. */
const BUILT_ON = { collapsibleHeading: "heading", collapsibleList: "list" } as const;

/** `options[name]`, or `false` when a feature it is built on is left out. */
const without = <N extends keyof typeof BUILT_ON>(options: BasicSetupOptions, name: N): BasicSetupOptions[N] | false =>
  options[BUILT_ON[name]] === false ? false : options[name];

/** A feature's extension, or none when it is left out. */
const use = <O>(given: O | false | undefined, make: (options: O | undefined) => Extension): Extension => (given === false ? [] : make(given));

/**
 * The blocks, marks, keys and input rules of a basic editor, with code blocks, block moves, the gap
 * cursor, the drop indicator and copy and paste with word processors' and other editors' HTML.
 * Callouts, alignment, a trailing paragraph, focus mode, typography and Markdown paste are features to
 * add beside it. Lists are nested, `" ` makes a quote and `> ` a toggle list.
 *
 * Each feature takes its options, or `false` to leave it out:
 * `basicSetup({ codeBlock: false, heading: { levels: 3 }, flatList: true, placeholder: "Write…" })`.
 */
export function basicSetup(options: BasicSetupOptions = {}): Extension {
  const quote: BlockquoteOptions = { trigger: '"', ...options.blockquote };
  // `> ` makes a toggle list, unless the quote takes it.
  const toggleTrigger = options.blockquote !== false && quote.trigger === ">" ? null : ">";
  const lists = options.flatList
    ? flatList({ toggleTrigger, ...(options.flatList === true ? {} : options.flatList) })
    : [
        use(options.list, list),
        use(without(options, "collapsibleList"), (o) => collapsibleList({ trigger: toggleTrigger, ...o })),
        use(options.checklist, checklist),
      ];
  const { placeholder: shown } = options;
  return [
    use(options.doc, doc),
    use(options.paragraph, paragraph),
    use(options.heading, heading),
    lists,
    use(without(options, "collapsibleHeading"), collapsibleHeading),
    use(options.blockquote, () => blockquote(quote)),
    use(options.codeBlock, codeBlock),
    use(options.horizontalRule, horizontalRule),
    use(options.hardBreak, hardBreak),
    use(options.bold, bold),
    use(options.italic, italic),
    use(options.underline, underline),
    use(options.strike, strike),
    use(options.code, code),
    use(options.subscript, subscript),
    use(options.superscript, superscript),
    use(options.color, color),
    use(options.link, link),
    use(options.clipboard, clipboard),
    use(options.history, history),
    use(options.selectionSync, selectionSync),
    use(options.blockKeys, blockKeys),
    use(options.blockActions, blockActions),
    use(options.inactiveSelection, inactiveSelection),
    use(options.compositionSpan, compositionSpan),
    use(options.gapCursor, gapCursor),
    use(options.dropIndicator, dropIndicator),
    use(options.clickBelow, clickBelow),
    use(options.baseKeymap, baseKeymap),
    shown === undefined ? [] : placeholder(typeof shown === "string" ? { text: shown } : shown),
  ];
}

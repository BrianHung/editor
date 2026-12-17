import {
  addEffects,
  definePlugin,
  effectValues,
  Facet,
  facetValue,
  isEditable,
  isInCode,
  isRemoteTransaction,
  Priority,
  StateEffect,
  withPriority,
} from "@editor-components/core";
import { changedMapping, skipHistory } from "@editor-components/core/internal";
import { closeHistory } from "prosemirror-history";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { canMarkAt } from "../utils/marks";
import { isSafeURL } from "./url";

/** A link just pasted as a link, still as it went in: where its text is, and where it goes. */
export interface PastedLink {
  from: number;
  to: number;
  url: string;
}

/**
 * Something a pasted link can become, for the paste menu: a mention of the page, a bookmark, an
 * embed. `command` turns the link into it, and without `dispatch` says whether it can (a bookmark
 * needs the link alone on its line).
 */
export interface PasteLinkChoice {
  /** What it is, as the menu names it: `"mention"`, `"bookmark"`, `"embed"`, or a kind of your own. */
  kind: string;
  command: (link: PastedLink) => Command;
}

const key = new PluginKey<PastedLink | null>("pasted-link");
const pasted = StateEffect.define<PastedLink>();

/** Whether the text is one web address and nothing else. */
const isLoneURL = (text: string) => /^https?:\/\/\S+$/i.test(text) && isSafeURL(text);

/**
 * Keeps the link just pasted over no selection, until anything else here changes the text or the
 * selection. Another peer's edit moves it, as long as it leaves the link whole. A paste a plugin
 * before it took (an image's address, an embed put in at once) never comes here.
 */
const pastedLinks = new Plugin<PastedLink | null>({
  key,
  state: {
    init: () => null,
    apply(tr, link, _old, state) {
      const set = effectValues(tr, pasted).at(-1);
      if (set) return set;
      if (!link || !(tr.docChanged || tr.selectionSet)) return link;
      if (!isRemoteTransaction(tr, state)) return null;
      const mapping = changedMapping(tr);
      const from = mapping.mapResult(link.from, 1);
      const to = mapping.mapResult(link.to, -1);
      return from.deletedAcross || to.deletedAcross || to.pos - from.pos !== link.to - link.from ? null : { ...link, from: from.pos, to: to.pos };
    },
  },
  props: {
    handlePaste(view, event) {
      const url = event.clipboardData?.getData("text/plain").trim() ?? "";
      const { state } = view;
      const { selection, schema } = state;
      const type = schema.marks.link;
      const { $from } = selection;
      if (!type || !selection.empty || !isEditable(state) || !isLoneURL(url) || isInCode($from)) return false;
      if (!canMarkAt($from, state.storedMarks ?? $from.marks(), type)) return false;
      const { from } = selection;
      const link: PastedLink = { from, to: from + url.length, url };
      const tr = state.tr.insertText(url, from).addMark(link.from, link.to, type.create({ href: url }));
      tr.setSelection(TextSelection.create(tr.doc, link.to)).setMeta("uiEvent", "paste").scrollIntoView();
      view.dispatch(addEffects(tr, pasted.of(link)));
      return true;
    },
  },
});

/**
 * What a pasted link can become: each choice an extension offers (`pasteLinkChoices.of(choice)`;
 * `defineMentions({ resolveLink })` offers `"mention"`, `defineEmbed()` `"bookmark"` and `"embed"`).
 * An editor with any choice has the paste menu's plugin: a web address pasted over no selection goes
 * in as a link, and `pastedLinkOf` keeps it until anything else changes. Over selected text, the
 * link mark links the text instead.
 */
export const pasteLinkChoices = Facet.define<PasteLinkChoice>({
  name: "pasteLinkChoices",
  // After every other paste handler: an image's address, or an embed put in at once, goes first.
  enables: withPriority(definePlugin(pastedLinks), Priority.low),
});

/** The link just pasted over no selection, until anything else changes; null when there is none. */
export const pastedLinkOf = (state: EditorState): PastedLink | null => key.getState(state) ?? null;

/**
 * What the pasted link can become now, in the order its extensions were given, then `"link"`, which
 * keeps it as it is: `["mention", "bookmark", "embed", "link"]`. Empty when nothing was just pasted, or
 * nothing but a link can be made of it.
 */
export function pasteLinkChoicesOf(state: EditorState): string[] {
  const link = pastedLinkOf(state);
  if (!link) return [];
  const kinds = facetValue(state, pasteLinkChoices).flatMap(({ kind, command }) => (command(link)(state) ? [kind] : []));
  return kinds.length ? [...new Set([...kinds, "link"])] : [];
}

/**
 * Turn the link just pasted (`pastedLinkOf`, or `link`) into what a choice makes of it, as an undo
 * step of its own, so undo gives the link back; `"link"` keeps it, and puts the cursor after it.
 */
export const pasteLinkAs =
  (kind: string, link?: PastedLink): Command =>
  (state, dispatch) => {
    const target = link ?? pastedLinkOf(state);
    if (!target) return false;
    if (kind === "link") {
      dispatch?.(skipHistory(state.tr.setSelection(TextSelection.create(state.doc, target.to))));
      return true;
    }
    const choice = facetValue(state, pasteLinkChoices).find((c) => c.kind === kind);
    return !!choice && choice.command(target)(state, dispatch && ((tr) => dispatch(closeHistory(tr))));
  };

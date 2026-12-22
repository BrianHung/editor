import {
  attrsReader,
  type Command,
  inputRule,
  markSpecs,
  plugins,
  union,
  ViewPlugin,
  type Extension,
  Effect,
  Facet,
  facetValue,
  mode,
  Prec,
} from "@editor-components/core";
import { type AttributeSpec, type MarkType, type Node, Fragment, type Mark, Slice, type MarkSpec } from "prosemirror-model";
import { type EditorState, Plugin, type PluginView, PluginKey, TextSelection } from "prosemirror-state";
import { canMark, withTyped, markType, canMarkAt } from "../utils/schema";
import { isDOMElement, isInCode, sameFor, changedMapping, skipHistory } from "@editor-components/core/internal";
import { InputRule } from "prosemirror-inputrules";
import type { EditorView } from "prosemirror-view";
import { type MarkSerializerSpec, markdownRules } from "@editor-components/markdown/rules";
import { inAutolink } from "../utils/markdown";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { history } from "@editor-components/extensions/history";

/** Which URLs `isSafeURL` lets through. */
export interface SafeURLOptions {
  /** The schemes a URL may have, lower case and without the colon. Default `["http", "https", "mailto", "tel"]`. */
  schemes?: readonly string[] | undefined;
  /**
   * The `data:` URLs it may be, by media type: prefixes (`["image/"]`), or a test of the type. By
   * default none: a `data:` URL can hold a page or a script.
   */
  data?: readonly string[] | ((type: string) => boolean) | undefined;
  /** Whether a URL without a scheme (`/docs`, `#top`, `a.png`) may be. Default true. */
  relative?: boolean | undefined;
}

const LINK_SCHEMES = ["http", "https", "mailto", "tel"];

function isSafeURL(url: string, { schemes = LINK_SCHEMES, data, relative = true }: SafeURLOptions = {}): boolean {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the control characters are the point.
  const read = url.replace(/[\u0000- \u007f]/g, "");
  if (!read) return false;
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(read)?.[1]?.toLowerCase();
  if (scheme === undefined) return relative;
  if (scheme !== "data") return schemes.includes(scheme);
  const type = /^data:([^;,]*)/i.exec(read)?.[1]?.toLowerCase() ?? "";
  return typeof data === "function" ? data(type) : !!data?.some((prefix) => type.startsWith(prefix));
}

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
const pasted = Effect.define<PastedLink>({ name: "pasted" });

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
      const set = Effect.valuesOf(tr, pasted).at(-1);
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
      if (!type || !selection.empty || !mode.isEditable(state) || !isLoneURL(url) || isInCode($from)) return false;
      if (!canMarkAt($from, state.storedMarks ?? $from.marks(), type)) return false;
      const { from } = selection;
      const link: PastedLink = { from, to: from + url.length, url };
      const tr = state.tr.insertText(url, from).addMark(link.from, link.to, type.create({ href: url }));
      tr.setSelection(TextSelection.create(tr.doc, link.to)).setMeta("uiEvent", "paste").scrollIntoView();
      view.dispatch(Effect.add(tr, pasted.of(link)));
      return true;
    },
  },
});

const pasteLinkChoice = Facet.define<PasteLinkChoice>({
  name: "pasteLinkChoice",
  // After every other paste handler: an image's address, or an embed put in at once, goes first.
  enables: Prec.low(plugins.of(pastedLinks)),
});

const pastedLinkOf = (state: EditorState): PastedLink | null => key.getState(state) ?? null;

function pasteLinkChoicesOf(state: EditorState): string[] {
  const link = pastedLinkOf(state);
  if (!link) return [];
  const kinds = facetValue(state, pasteLinkChoice).flatMap(({ kind, command }) => (command(link)(state) ? [kind] : []));
  return kinds.length ? [...new Set([...kinds, "link"])] : [];
}

const pasteLinkAs =
  (kind: string, link?: PastedLink): Command =>
  (state, dispatch) => {
    const target = link ?? pastedLinkOf(state);
    if (!target) return false;
    if (kind === "link") {
      dispatch?.(skipHistory(state.tr.setSelection(TextSelection.create(state.doc, target.to))));
      return true;
    }
    const choice = facetValue(state, pasteLinkChoice).find((c) => c.kind === kind);
    return !!choice && choice.command(target)(state, dispatch && ((tr) => dispatch(history.isolate(tr))));
  };

function normalizeHref(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  // A host before any scheme check: `localhost:3000` and `example.com:8080` read as schemes otherwise.
  if (/^(localhost|[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,})(:\d+)?([/?#]|$)/i.test(text)) return `https://${text}`;
  if (/^[^@/:]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}$/i.test(text)) return `mailto:${text}`;
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return isSafeURL(text) ? text : null;
  if (/^(\/|#|\?|\.\.?\/)/.test(text)) return text;
  return null;
}

/** A link in the document: where it starts and ends, and where it goes. */
export interface LinkRange {
  from: number;
  to: number;
  href: string;
}

function linkAt(state: EditorState, range: { from: number; to: number } = state.selection): LinkRange | null {
  const type = state.schema.marks.link;
  const { from, to } = range;
  if (from < 0 || to > state.doc.content.size) return null;
  const $from = state.doc.resolve(from);
  const $to = state.doc.resolve(to);
  if (!type || $from.parent !== $to.parent || !$from.parent.inlineContent) return null;
  return linkRuns($from.parent, $from.start(), type).find((r) => r.from <= from && to <= r.to) ?? null;
}

const linkAttrs = { href: { validate: "string" }, title: { default: null, validate: "string|null" } } as const satisfies Record<string, AttributeSpec>;

const linkAttrsOf = attrsReader(linkAttrs);

/** A block's runs of text carrying one link each. */
function linkRuns(parent: Node, start: number, type: MarkType): LinkRange[] {
  const runs: LinkRange[] = [];
  let pos = start;
  parent.forEach((node) => {
    const mark = type.isInSet(node.marks);
    const end = pos + node.nodeSize;
    if (mark) {
      const last = runs.at(-1);
      const { href } = linkAttrsOf(mark);
      if (last && last.to === pos && last.href === href) last.to = end;
      else runs.push({ from: pos, to: end, href });
    }
    pos = end;
  });
  return runs;
}

/** What `link.set` acts on: the whole link around the cursor or selection, or else the selected text. */
const linkTarget = (state: EditorState) => linkAt(state) ?? (state.selection.empty ? null : state.selection);

/** Options for `link.set`. */
export interface SetLinkOptions {
  /** The link's title, shown as a tooltip. Default the title the link already has, or none. */
  title?: string | null | undefined;
}

/**
 * Link the selected text, or point the link around the cursor or selection somewhere else, all of
 * it from its first character to its last, as one undo step. Refuses
 * hrefs `isSafeURL` refuses (pass typed text through `normalizeHref` first), a bare cursor outside
 * a link, and text that can't carry a link (code).
 */
const setLink =
  (href: string, { title }: SetLinkOptions = {}): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.link;
    const range = linkTarget(state);
    if (!type || !range || !isSafeURL(href) || !canMark(state.doc, range.from, range.to, type)) return false;
    if (dispatch) {
      const old = linkAt(state) ? type.isInSet(state.doc.nodeAt(range.from)?.marks ?? []) : undefined;
      const mark = type.create({ href, title: title === undefined ? (old ? linkAttrsOf(old).title : null) : title });
      dispatch(state.tr.removeMark(range.from, range.to, type).addMark(range.from, range.to, mark));
    }
    return true;
  };

/** Take off the link around the cursor or selection, all of it, or every link in the selection. */
const removeLink: Command = (state, dispatch) => {
  const type = state.schema.marks.link;
  if (!type) return false;
  const range = linkAt(state) ?? state.selection;
  if (!state.doc.rangeHasMark(range.from, range.to, type)) return false;
  dispatch?.(state.tr.removeMark(range.from, range.to, type));
  return true;
};

const URL_PATTERN = /^(https?:\/\/|mailto:)[^\s]+$/i;

/** A URL pasted over selected text links it, as one undo step, instead of replacing it. */
const pasteOverSelection = new Plugin({
  props: {
    handlePaste(view, event) {
      const text = event.clipboardData?.getData("text/plain")?.trim();
      if (!text || !URL_PATTERN.test(text) || view.state.selection.empty) return false;
      return setLink(text)(view.state, view.dispatch);
    },
  },
});

/** Where an editor's last press went down, to tell a click from a drag that selects. */
class Press implements PluginView {
  at: { x: number; y: number } | null = null;

  constructor(private readonly view: EditorView) {
    view.dom.addEventListener("mousedown", this.down);
  }

  private readonly down = (event: MouseEvent) => {
    this.at = { x: event.clientX, y: event.clientY };
  };

  destroy() {
    this.view.dom.removeEventListener("mousedown", this.down);
  }
}

const presses = ViewPlugin.define("linkPresses", (view) => new Press(view));

/**
 * Where the text can't be edited (the `"comment"` and `"view"` modes), a click on a link opens it in
 * a new tab, as on a page; a press dragged into a selection doesn't. Where it can, a click places
 * the cursor in the link, and the link popover offers to open it.
 */
const openOnClick = new Plugin({
  view: presses.view,
  props: {
    handleDOMEvents: {
      click(view, event) {
        if (view.editable || event.button !== 0 || !isDOMElement(event.target)) return false;
        const link = event.target.closest("a[href]");
        const href = link?.getAttribute("href");
        if (!link || !href || !view.dom.contains(link) || !isSafeURL(href)) return false;
        const from = presses.get(view)?.at;
        if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 4) return false;
        event.preventDefault();
        view.dom.ownerDocument.defaultView?.open(href, "_blank", "noopener,noreferrer");
        return true;
      },
    },
  },
});

/**
 * `url` less the punctuation that ends the sentence after it (`see example.com.`). A `)` closing one
 * the address opened stays: `…/Rust_(programming_language)`.
 */
function trimURL(url: string): string {
  let end = url.length;
  for (;;) {
    const c = url[end - 1];
    if (c === ")") {
      const kept = url.slice(0, end);
      if (kept.split("(").length >= kept.split(")").length) break;
    } else if (!c || !/[.,;:!?'"\]]/.test(c)) break;
    end--;
  }
  return url.slice(0, end);
}

/**
 * A web address typed and followed by a space becomes a link: `https://…`, `http://…` or `www.…`.
 * Not in code, nor in text that is already a link. Backspace right after takes it back.
 */
const autolinkRule = (type: MarkType) =>
  new InputRule(
    // A line break or other inline node before the address reads as `\ufffc`.
    /(?:^|[\s(\ufffc])((?:https?:\/\/|www\.)[^\s<>\ufffc]+)\s$/i,
    (state, match, start, end, typed) => {
      const address = match[1];
      if (!address) return null;
      const url = trimURL(address);
      const href = normalizeHref(url);
      const { tr, to: space } = withTyped(state, match, start, end, typed);
      // The address ends just before the space.
      const from = space - 1 - address.length;
      const to = from + url.length;
      if (!href || from >= to || tr.doc.rangeHasMark(from, to, type) || !canMark(tr.doc, from, to, type)) return null;
      return tr.addMark(from, to, type.create({ href }));
    },
    { inCodeMark: false },
  );

/** Web addresses in text, as `autolinkRule` reads a typed one. */
const URLS = /(?<![^\s(\ufffc])(?:https?:\/\/|www\.)[^\s<>\ufffc]+/gi;

/** `fragment` with each web address in its text linked: not in code, nor in what is a link already. */
function linkify(fragment: Fragment, type: MarkType): Fragment {
  const nodes: Node[] = [];
  fragment.forEach((node) => {
    if (!node.isText) {
      // A wrapper (a quote, a list) allows no marks itself: only text's own block is asked.
      nodes.push(node.type.spec.code || (node.inlineContent && !node.type.allowsMarkType(type)) ? node : node.copy(linkify(node.content, type)));
      return;
    }
    const text = node.text ?? "";
    if (type.isInSet(node.marks) || node.marks.some((mark) => mark.type.spec.code)) {
      nodes.push(node);
      return;
    }
    let at = 0;
    for (const match of text.matchAll(URLS)) {
      const url = trimURL(match[0]);
      const href = normalizeHref(url);
      if (!href) continue;
      if (match.index > at) nodes.push(node.cut(at, match.index));
      nodes.push(node.cut(match.index, match.index + url.length).mark(type.create({ href }).addToSet(node.marks)));
      at = match.index + url.length;
    }
    if (at < text.length) nodes.push(node.cut(at));
  });
  return Fragment.from(nodes);
}

/** Web addresses in pasted text are linked, as `autolink` links a typed one, unless pasted into code. */
const linkPastedText = plugins.of(
  ({ schema }) =>
    new Plugin({
      props: {
        transformPasted: (slice, view) =>
          isInCode(view.state.selection.$from) ? slice : new Slice(linkify(slice.content, markType(schema, "link")), slice.openStart, slice.openEnd),
      },
    }),
);

/** Options for `link`. */
export interface LinkOptions {
  /** Whether a web address typed and followed by a space, or in pasted text, becomes a link. Default true. */
  autolink?: boolean | undefined;
}

// One object for every call, so adding the feature twice adds one spec.
const linkSpecs = {
  link: {
    attrs: linkAttrs,
    inclusive: false,
    parseDOM: [
      {
        tag: "a[href]",
        getAttrs: (dom) => {
          const href = dom.getAttribute("href") ?? "";
          return isSafeURL(href) && { href, title: dom.getAttribute("title") };
        },
      },
    ],
    toDOM: (mark) => {
      const { href, title } = linkAttrsOf(mark);
      return ["a", { href: isSafeURL(href) ? href : null, title }, 0];
    },
  },
} satisfies Record<string, MarkSpec>;

// Made once for each set of options, so the feature added twice adds the same parts.
const linkParts = sameFor(
  (autolink: Exclude<LinkOptions["autolink"], undefined>): Extension =>
    union(
      markSpecs.of(linkSpecs),
      plugins.of(pasteOverSelection),
      plugins.of(openOnClick),
      autolink
        ? union(
            inputRule.of(({ schema }) => autolinkRule(markType(schema, "link"))),
            linkPastedText,
          )
        : union(),
      link.markdown,
    ),
);

/**
 * Links, with `link.set(href)`, `link.remove` and `link.at(state)`: a URL pasted over selected text
 * links it, and with `autolink` a web address typed, or in pasted text, becomes one.
 */
export function link({ autolink = true }: LinkOptions = {}): Extension {
  return linkParts(autolink);
}

/** Whether `href` needs CommonMark's `<…>` form: a space or line break ends a bare destination. */
const bracketed = (href: string) => /[\s<>]/.test(href);

/** Whether `mark`, opening at `index` of `parent`, is written as an autolink, `<https://…>`: an address with no title, its whole text. */
function isAutolink(mark: Mark, parent: Node, index: number): boolean {
  const { href, title } = linkAttrsOf(mark);
  const text = parent.child(index);
  if (title || bracketed(href) || !/^\w+:/.test(href) || text.text !== href || text.marks[text.marks.length - 1] !== mark) return false;
  return index === parent.childCount - 1 || !mark.isInSet(parent.child(index + 1).marks);
}

/**
 * Links as prosemirror-markdown writes them, but an address with a space in it is written
 * `<a b.html>`, which reads back whole, where the bare form ends the link at the space, and a
 * backslash in the address or title is escaped, so it can't escape the character after it.
 */
const linkWriter: MarkSerializerSpec = {
  open: (state, mark, parent, index) => {
    if (!isAutolink(mark, parent, index)) return "[";
    inAutolink.add(state);
    return "<";
  },
  close: (state, mark) => {
    if (inAutolink.delete(state)) return ">";
    const { href, title } = linkAttrsOf(mark);
    const destination = bracketed(href) ? `<${href.replace(/[<>\\]/g, "\\$&")}>` : href.replace(/[()"\\]/g, "\\$&");
    return `](${destination}${title ? ` "${title.replace(/["\\]/g, "\\$&")}"` : ""})`;
  },
  mixable: true,
};

/**
 * Links as `[text](href "title")`, or `<href>` when the text is the address; an address with a
 * space is `[text](<a b.html>)`. Bare addresses read as links, as on GitHub.
 */
link.markdown = markdownRules.of({
  marks: { link: linkWriter },
  tokens: { link: { mark: "link", getAttrs: (token) => ({ href: token.attrGet("href"), title: token.attrGet("title") || null }) } },
});

/** A link's `href` and `title`. */
link.attrsOf = linkAttrsOf;

/**
 * Whether a URL is safe to keep and hand to a browser: one of `schemes`, a `data:` URL of an
 * allowed type, or a relative one, its scheme read as a browser reads it.
 */
link.isSafeURL = isSafeURL;

/**
 * What someone typed into a link field, as an href to keep, or null when it isn't one. Bare domains
 * get `https://` (`example.com/a` is `https://example.com/a`), an email address gets `mailto:`,
 * relative links (`/docs`, `#top`, `./a`) stay as they are, and anything `isSafeURL` refuses
 * (`javascript:`) is null.
 */
link.normalizeHref = normalizeHref;

/** Link the selection, or the link at the cursor, to `href`: `link.set(href, { title })`. */
link.set = setLink;

/** Take the link off the selection, or off the whole link at the cursor. */
link.remove = removeLink;

/**
 * The link around the cursor, or around the whole selection, from its first character to its
 * last; null when there is none, or the selection reaches outside it. Given a `range`, the link
 * around that instead: `link.at(state, { from: pos, to: pos + 1 })` for the link a character is in.
 */
link.at = linkAt;

/**
 * Turn the link just pasted (`link.pastedOf`, or `link`) into what a choice makes of it, as an undo
 * step of its own, so undo gives the link back; `"link"` keeps it, and puts the cursor after it.
 */
link.pasteAs = pasteLinkAs;

/**
 * What a pasted link can become: each choice an extension offers (`pasteLinkChoices.of(choice)`;
 * `mentions({ resolveLink })` offers `"mention"`, `embed()` `"bookmark"` and `"embed"`).
 * An editor with any choice has the paste menu's plugin: a web address pasted over no selection goes
 * in as a link, and `link.pastedOf` keeps it until anything else changes. Over selected text, the
 * link mark links the text instead.
 */
link.pasteChoice = pasteLinkChoice;

/**
 * What the pasted link can become now, in the order its extensions were given, then `"link"`, which
 * keeps it as it is: `["mention", "bookmark", "embed", "link"]`. Empty when nothing was just pasted, or
 * nothing but a link can be made of it.
 */
link.pasteChoicesOf = pasteLinkChoicesOf;

/** The link just pasted over no selection, until anything else changes; null when there is none. */
link.pastedOf = pastedLinkOf;

import { deleteBackward, type Extension, inputRule, nodeSpecs, plugins, Prec, union } from "@editor-components/core";
import { link } from "@editor-components/extensions/link";
import {
  deleteMentionBefore,
  unmentionBackward,
  selectMentionBefore,
  insertMention,
  linkLookups,
  linkMentionChoice,
  openLinkMentions,
  type ResolveLink,
  pageLinkRule,
  type ResolvePage,
  defaultMentionKinds,
  type MentionKind,
  mentionSpec,
  mentionAttrsOf,
  dataAttr,
  OPTIONAL,
  mentionText,
} from "./schema";
import { sameFor } from "@editor-components/core/internal";
import { markdownRules, htmlElement, htmlTag } from "@editor-components/markdown/rules";

const element = htmlElement("html_mention", (tag, attrs) => tag === "span" && attrs["data-node"] === "mention", { atom: true });

const mentionsMarkdown = ({ kinds = defaultMentionKinds }: Pick<MentionsOptions, "kinds"> = {}) =>
  markdownRules.of({
    nodes: {
      mention: (state, node) => {
        const attrs = mentionAttrsOf(node);
        const data = Object.fromEntries(OPTIONAL.map((name) => [dataAttr(name), attrs[name]]));
        const open = htmlTag("span", { "data-node": "mention", "data-id": attrs.id, "data-kind": attrs.kind, "data-label": attrs.label, ...data });
        state.text(`${open}${state.esc(mentionText(attrs, kinds))}</span>`, false);
      },
    },
    tokens: {
      html_mention: {
        node: "mention",
        getAttrs: (token) => ({
          id: token.attrGet("data-id") ?? "",
          kind: token.attrGet("data-kind") ?? "person",
          label: token.attrGet("data-label") ?? token.content,
          ...Object.fromEntries(OPTIONAL.map((name) => [name, token.attrGet(dataAttr(name))])),
        }),
      },
    },
    plugins: [element],
  });

/** The mention node's spec, one for each set of options, so adding the feature twice adds one spec. */
const mentionSpecs = sameFor((kinds: Record<string, MentionKind>, selectable: boolean) => ({ mention: mentionSpec({ kinds, selectable }) }));

/** Options for `mentions`. */
export interface MentionsOptions {
  /** How each kind reads as plain text. Defaults to `@` before people, groups and dates, `#` before channels, and nothing before the rest. */
  kinds?: Record<string, MentionKind> | undefined;
  /** Turn a typed `[[Title]]` into a mention of the page this finds. Without it, `[[` is text. */
  resolvePage?: ResolvePage | undefined;
  /**
   * Looks up a web page's title and icon, for mentions of it. With it, a web address pasted over no
   * selection offers "Mention" in the paste menu (`link.pasteChoice`): a chip with the site's icon and
   * the page's title, showing the address's host until this answers and the address if it fails.
   * It may answer at once or with a promise.
   */
  resolveLink?: ResolveLink | undefined;
  /**
   * What Backspace just after a mention does: `"delete"` it whole (the default), `"select"` it so the
   * next Backspace deletes it, or turn it back into `"text"`, less its last character.
   */
  backspace?: "delete" | "select" | "text" | undefined;
  /**
   * Whether a mention can be the selected node, as a click selects it. When false, the caret only
   * steps over it. Default true.
   */
  selectable?: boolean | undefined;
}

/**
 * Mentions of people, pages, issues, channels, dates, web pages or any kind of your own: the `mention` node, and Backspace after one deleting it whole
 * (`backspace: "select"` selects it first; `"text"` turns it back into text). Insert one with
 * `mentions.insert` from an `@` completion. With `resolveLink`, a pasted web address can become a
 * mention of its page, from the paste menu. Dates, their picker and their words are
 * `dateMentions()` from `@editor-components/mentions/dates`, so an app without them doesn't load them.
 */
export function mentions({ kinds = defaultMentionKinds, resolvePage, resolveLink, backspace = "delete", selectable = true }: MentionsOptions = {}): Extension {
  const press = { delete: deleteMentionBefore, select: selectMentionBefore, text: unmentionBackward }[backspace];
  return union(
    nodeSpecs.of(mentionSpecs(kinds, selectable)),
    resolvePage ? inputRule.of(pageLinkRule(resolvePage)) : union(),
    Prec.high(deleteBackward.handlers.of(press)),
    plugins.of(openLinkMentions()),
    resolveLink ? union(link.pasteChoice.of(linkMentionChoice), linkLookups(resolveLink)) : union(),
    mentions.markdown({ kinds }),
  );
}

/**
 * Mentions have no Markdown, so each is the HTML it writes, with its attributes:
 * `<span data-node="mention" data-id="u1" data-kind="person" data-label="Ada">@Ada</span>`. A renderer
 * shows the text, `@Ada`, and reading it back keeps what the mention points at.
 */
mentions.markdown = mentionsMarkdown;

/** A mention's attributes, typed. */
mentions.attrsOf = mentionAttrsOf;

/**
 * A mention: an inline atom with `id`, `kind`, `label`, and optionally `icon`, `identifier`,
 * `status`, `url` and a date's `date`, `end`, `timeZone` and `format`. In HTML it is `<span data-node="mention" data-kind data-id>@<span data-slot="mention-label">label</span></span>`, with
 * `data-icon`, `data-identifier`, `data-status`, `data-url`, `data-date`, `data-end`, `data-time-zone` and `data-format` when set, and
 * an empty `data-label` when it has no label and shows its address; as plain text, `@label`.
 * The `@` is its kind's prefix.
 */
mentions.spec = mentionSpec;

/** People, groups and dates read as `@Ada`, channels as `#general`, and everything else as its label. */
mentions.defaultKinds = defaultMentionKinds;

/**
 * Put a mention in, followed by a space, in place of `range` (a completion's `@ad`) if given, else
 * the selection.
 */
mentions.insert = insertMention;

/**
 * Backspace just after a mention turns it back into its text, less the last character
 * (`@Ada Lovelac`). Follow it with autocomplete's `autocompletion.open` to open the list on that text,
 * so the next pick replaces it.
 */
mentions.unmentionBackward = unmentionBackward;

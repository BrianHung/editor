import { defineMarkdown, type MarkSerializerSpec } from "@editor-components/markdown";
import { defaultMarkWriter } from "./defaults";

const plain = defaultMarkWriter("link");

/** Whether `href` needs CommonMark's `<…>` form: a space or line break ends a bare destination. */
const bracketed = (href: string) => /[\s<>]/.test(href);

/**
 * prosemirror-markdown's link writer, but an address with a space in it is written `<a b.html>`,
 * which reads back whole, where the bare form ends the link at the space.
 */
const link: MarkSerializerSpec = {
  open: (state, mark, parent, index) =>
    bracketed(mark.attrs.href) ? "[" : typeof plain.open === "string" ? plain.open : plain.open(state, mark, parent, index),
  close: (state, mark, parent, index) => {
    const { href, title } = mark.attrs;
    if (!bracketed(href)) return typeof plain.close === "string" ? plain.close : plain.close(state, mark, parent, index);
    return `](<${href.replace(/[<>\\]/g, "\\$&")}>${title ? ` "${title.replace(/"/g, '\\"')}"` : ""})`;
  },
  mixable: true,
};

/**
 * Links as `[text](href "title")`, or `<href>` when the text is the address; an address with a
 * space is `[text](<a b.html>)`. Bare addresses read as links, as on GitHub.
 */
export const defineLinkMarkdown = () =>
  defineMarkdown({
    marks: { link },
    tokens: { link: { mark: "link", getAttrs: (token) => ({ href: token.attrGet("href"), title: token.attrGet("title") || null }) } },
  });

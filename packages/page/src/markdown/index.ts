import { defineMarkdown } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { DEFAULT_PAGE_ATTRS, PAGE_ATTR_NAMES } from "#internal";

/** The document with `title` as its title's text, or the title it has when `title` is undefined. */
function withTitle(doc: Node, title: string | undefined): Node {
  const first = doc.firstChild;
  if (first?.type.name !== "title") return doc;
  if (title !== undefined) return doc.copy(doc.content.replaceChild(0, first.type.create(first.attrs, title ? doc.type.schema.text(title) : null)));
  // No title in the front matter: a first `# heading` is the title, as in a README.
  const next = doc.maybeChild(1);
  if (first.content.size || next?.type.name !== "heading" || next.attrs.level !== 1) return doc;
  const text = next.textContent;
  const rest = doc.content.cut(first.nodeSize + next.nodeSize);
  const { paragraph } = doc.type.schema.nodes;
  return doc.type.create(doc.attrs, [
    first.type.create(first.attrs, text ? doc.type.schema.text(text) : null),
    ...(rest.childCount ? rest.content : paragraph ? [paragraph.create()] : []),
  ]);
}

/**
 * A page's title and settings as front matter: `title`, and each setting that isn't its default
 * (`icon`, `cover`, `fullWidth`…), as JSON values. Reading Markdown without a `title` takes a first
 * `# heading` as the title.
 */
export const definePageMarkdown = () =>
  defineMarkdown({
    // The title is written as front matter.
    nodes: { title: () => {} },
    frontMatter: {
      write: (doc) => {
        const data: Record<string, unknown> = {};
        if (doc.firstChild?.type.name === "title") data.title = doc.firstChild.textContent;
        for (const name of PAGE_ATTR_NAMES) if (name in doc.attrs && doc.attrs[name] !== DEFAULT_PAGE_ATTRS[name]) data[name] = doc.attrs[name];
        return data;
      },
      read: (doc, data) => {
        let attrs = doc.attrs;
        for (const name of PAGE_ATTR_NAMES) {
          if (!(name in data) || !(name in doc.attrs)) continue;
          const next = { ...attrs, [name]: data[name] };
          try {
            // Checked on the smallest page with them, not the whole document.
            (doc.type.createAndFill(next) ?? doc.type.create(next, doc.content)).check();
            attrs = next;
          } catch {
            // A value the page can't take is left at its default.
          }
        }
        const titled = withTitle(doc, typeof data.title === "string" ? data.title : "title" in data ? String(data.title ?? "") : undefined);
        return attrs === doc.attrs ? titled : doc.type.create(attrs, titled.content, titled.marks);
      },
    },
  });

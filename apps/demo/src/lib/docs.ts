// The docs' pages, in sidebar order. Each `docs` page is src/pages/docs/<id>/page.mdx, served at
// /docs/<id>/ (docs/<id>/index.html) with its Markdown at /docs/<id>.md.

export type DocLink = { id: string; title: string; href: string };
export type DocGroup = { label: string; links: DocLink[] };

const doc = (id: string, title: string): DocLink => ({ id, title, href: `/docs/${id}/` });

export const SECTIONS: DocLink[] = [
  { id: "introduction", title: "Introduction", href: "/" },
  doc("components", "Components"),
  doc("installation", "Installation"),
  doc("styling", "Styling"),
  doc("extensions", "Extensions"),
  doc("prosemirror", "Use with ProseMirror"),
  doc("registry", "Registry"),
];

export const COMPONENTS: DocLink[] = [
  doc("page-editor", "Page Editor"),
  doc("message-composer", "Message Composer"),
  doc("slash-menu", "Slash Menu"),
  doc("mention-menu", "Mentions"),
  doc("formatting-toolbar", "Formatting Toolbar"),
  doc("block-handle", "Block Handle"),
  doc("toggle-heading", "Toggle Heading"),
  doc("link-popover", "Link Popover"),
  doc("hover-preview", "Hover Preview"),
  doc("table", "Table"),
  doc("math", "Math"),
  doc("image", "Image"),
  doc("video", "Video"),
  doc("embed", "Embed"),
  doc("columns", "Columns"),
  doc("table-of-contents", "Table of Contents"),
  doc("code-block", "Code Block"),
  doc("emoji", "Emoji"),
  doc("find", "Find and Replace"),
];

/** The pages with their own MDX under src/pages/docs. */
export const DOC_IDS = [...SECTIONS, ...COMPONENTS].filter((l) => l.href.startsWith("/docs/")).map((l) => l.id);

export const DOC_GROUPS: DocGroup[] = [
  { label: "Sections", links: SECTIONS },
  { label: "Components", links: COMPONENTS },
];

/** Every page in reading order, for Previous and Next. */
export const READING_ORDER: DocLink[] = [...SECTIONS, ...COMPONENTS];

export function neighbors(href: string) {
  const i = READING_ORDER.findIndex((l) => l.href === href);
  return i < 0 ? {} : { previous: READING_ORDER[i - 1], next: READING_ORDER[i + 1] };
}

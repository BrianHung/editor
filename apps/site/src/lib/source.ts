import type { DocGroup, DocLink } from "@brianhung/docs-ui";
import { docs } from "collections/server";
import { loader } from "fumadocs-core/source";

/** Every page, at its path: `/` and `/docs/<id>/`. The sidebar's order is `content/meta.json`. */
export const source = loader({ baseUrl: "/", source: docs.toFumadocsSource() });

export type Page = NonNullable<ReturnType<typeof source.getPage>>;

const href = (url: string) => (url.endsWith("/") ? url : `${url}/`);
const idOf = (url: string, name: string) => (url === "/" ? name.toLowerCase() : (url.split("/").filter(Boolean).at(-1) ?? name));

/** The page tree's separators are its groups, each with its pages under it. */
const GROUPS: DocGroup[] = source.getPageTree().children.reduce<DocGroup[]>((groups, node) => {
  if (node.type === "separator") groups.push({ label: String(node.name), links: [] });
  else if (node.type === "page") groups.at(-1)?.links.push({ id: idOf(node.url, String(node.name)), title: String(node.name), href: href(node.url) });
  return groups;
}, []);

/** The sidebar: the groups, where a page named as its group is its Overview, so the heading isn't repeated under it. */
export const SIDEBAR: DocGroup[] = GROUPS.map((g) => ({
  ...g,
  links: g.links.map((link) => (link.title === g.label ? { ...link, title: "Overview" } : link)),
}));

const group = (label: string) => GROUPS.find((g) => g.label === label)?.links ?? [];

export const COMPONENTS: DocLink[] = group("Components");

/** Previous and Next step through every page, in the sidebar's order. */
export const READING_ORDER: DocLink[] = GROUPS.flatMap((g) => g.links);

/** A page that `content/` has, or a build error naming the one it lacks. */
function pageAt(slugs: string[]): Page {
  const page = source.getPage(slugs);
  if (!page) throw new Error(`No page at content/${slugs.join("/") || "index"}.mdx`);
  return page;
}

export const docPage = (id: string) => pageAt(["docs", id]);
export const homePage = () => pageAt([]);

export const DOC_IDS = source.getPages().flatMap((p) => (p.slugs[0] === "docs" && p.slugs[1] ? [p.slugs[1]] : []));

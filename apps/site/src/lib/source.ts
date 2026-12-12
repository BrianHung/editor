import type { DocGroup, DocLink } from "@brianhung/docs-ui";
import { docs } from "collections/server";
import { loader } from "fumadocs-core/source";

/** Every page, at its path: `/` and `/docs/<id>/`. The sidebar's order is `content/meta.json`. */
export const source = loader({ baseUrl: "/", source: docs.toFumadocsSource() });

export type Page = NonNullable<ReturnType<typeof source.getPage>>;

const href = (url: string) => (url.endsWith("/") ? url : `${url}/`);
const idOf = (url: string, name: string) => (url === "/" ? name.toLowerCase() : (url.split("/").filter(Boolean).at(-1) ?? name));

/** The sidebar: the page tree's separators are its groups. */
export const SIDEBAR: DocGroup[] = source.getPageTree().children.reduce<DocGroup[]>((groups, node) => {
  if (node.type === "separator") groups.push({ label: String(node.name), links: [] });
  else if (node.type === "page") groups.at(-1)?.links.push({ id: idOf(node.url, String(node.name)), title: String(node.name), href: href(node.url) });
  return groups;
}, []);

const group = (label: string) => SIDEBAR.find((g) => g.label === label)?.links ?? [];

export const SECTIONS: DocLink[] = group("Sections");
export const COMPONENTS: DocLink[] = group("Components");

/** Previous and Next step through the sections and the components. */
export const READING_ORDER: DocLink[] = [...SECTIONS, ...COMPONENTS];

/** A page that `content/` has, or a build error naming the one it lacks. */
function pageAt(slugs: string[]): Page {
  const page = source.getPage(slugs);
  if (!page) throw new Error(`No page at content/${slugs.join("/") || "index"}.mdx`);
  return page;
}

export const docPage = (id: string) => pageAt(["docs", id]);
export const homePage = () => pageAt([]);

export const DOC_IDS = source.getPages().flatMap((p) => (p.slugs[0] === "docs" && p.slugs[1] ? [p.slugs[1]] : []));

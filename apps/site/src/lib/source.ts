import type { DocGroup, DocLink } from "@brianhung/docs-ui";
import { docs } from "collections/server";
import { loader } from "fumadocs-core/source";

/** Every page, at its path: `/`, `/docs/<id>/`, `/examples/<id>/`. The sidebar's order is `content/meta.json`. */
export const source = loader({ baseUrl: "/", source: docs.toFumadocsSource() });

export type Page = NonNullable<ReturnType<typeof source.getPage>>;

const href = (url: string) => (url.endsWith("/") ? url : `${url}/`);
const idOf = (url: string, name: string) => (url === "/" ? name.toLowerCase() : url.split("/").filter(Boolean).at(-1)!);

/** The sidebar: the page tree's separators are its groups. */
export const SIDEBAR: DocGroup[] = source.getPageTree().children.reduce<DocGroup[]>((groups, node) => {
  if (node.type === "separator") groups.push({ label: String(node.name), links: [] });
  else if (node.type === "page") groups.at(-1)!.links.push({ id: idOf(node.url, String(node.name)), title: String(node.name), href: href(node.url) });
  return groups;
}, []);

const group = (label: string) => SIDEBAR.find((g) => g.label === label)?.links ?? [];

export const SECTIONS: DocLink[] = group("Sections");
export const COMPONENTS: DocLink[] = group("Components");
export const EXAMPLES: DocLink[] = group("Examples");

/** Previous and Next step through the sections and the components, not the examples. */
export const READING_ORDER: DocLink[] = [...SECTIONS, ...COMPONENTS];

export const docPage = (id: string) => source.getPage(["docs", id]);
export const examplePage = (id: string) => source.getPage(["examples", id]);
export const homePage = () => source.getPage([])!;

export const DOC_IDS = source.getPages().flatMap((p) => (p.slugs[0] === "docs" ? [p.slugs[1]!] : []));
export const EXAMPLE_IDS = source.getPages().flatMap((p) => (p.slugs[0] === "examples" ? [p.slugs[1]!] : []));

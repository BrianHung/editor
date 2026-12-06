import { DocsMain, PageHeader } from "@brianhung/docs-ui";
import { components } from "@brianhung/docs-ui/mdx";
import { articleLd, JsonLd, pageMetadata, tocItems } from "@brianhung/docs-ui/server";
import type { TOCItemType } from "fumadocs-core/toc";
import type { MDXContent } from "mdx/types";
import { ComponentGrid } from "@/components/component-grid";
import { REPO, site } from "@/lib/site";
import { docPage, examplePage } from "@/lib/source";

/** A page's compiled MDX (`index.mdx?collection=docs`). Its `toc` is a list, or a function of the page's props. */
export type Mdx = { default: MDXContent; toc: TOCItemType[] | ((props: object) => TOCItemType[]) };

/** "On this page", from the page's headings. */
export const tocOf = (mdx: Mdx) => tocItems(typeof mdx.toc === "function" ? mdx.toc({}) : mdx.toc);

/**
 * `/docs/<id>/`. Each page is its own route (`scripts/routes.ts` writes them), importing its own MDX,
 * so a page's JavaScript holds its own demos and not every page's.
 */
export function docRoute(id: string, mdx: Mdx) {
  const page = docPage(id)!;
  const meta = { path: `/docs/${id}/`, heading: page.data.title, description: page.data.description ?? "" };
  const Content = mdx.default;
  return {
    metadata: pageMetadata(site, meta),
    Page: () => (
      <DocsMain toc={tocOf(mdx)}>
        <JsonLd data={articleLd(site, meta, REPO)} />
        <PageHeader title={page.data.title} description={page.data.description} md={`/docs/${id}.md`} />
        <div className="mt-8 flex flex-col gap-4">
          <Content components={{ ...components, ComponentGrid }} />
        </div>
      </DocsMain>
    ),
  };
}

/** `/examples/<id>/`: no "On this page", no JSON-LD. */
export function exampleRoute(id: string, mdx: Mdx) {
  const page = examplePage(id)!;
  const Content = mdx.default;
  return {
    metadata: pageMetadata(site, { path: `/examples/${id}/`, heading: page.data.title, description: page.data.description ?? "" }),
    Page: () => (
      <DocsMain>
        <PageHeader title={page.data.title} description={page.data.description} md={`/examples/${id}.md`} />
        <div className="mt-8 flex flex-col gap-4">
          <Content components={components} />
        </div>
      </DocsMain>
    ),
  };
}

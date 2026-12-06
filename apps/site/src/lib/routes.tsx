import { components } from "@brianhung/docs-ui/mdx";
import { articleLd, JsonLd, type Mdx, MdxPage, pageMetadata } from "@brianhung/docs-ui/server";
import { ComponentGrid } from "@/components/component-grid";
import { REPO, site } from "@/lib/site";
import { docPage, examplePage } from "@/lib/source";

/** `/docs/<id>/`, with "On this page" and JSON-LD. */
export function docRoute(id: string, mdx: Mdx) {
  const { title, description } = docPage(id)!.data;
  const meta = { path: `/docs/${id}/`, heading: title, description: description ?? "" };
  return {
    metadata: pageMetadata(site, meta),
    Page: () => (
      <MdxPage mdx={mdx} title={title} description={description} md={`/docs/${id}.md`} components={{ ...components, ComponentGrid }}>
        <JsonLd data={articleLd(site, meta, REPO)} />
      </MdxPage>
    ),
  };
}

/** `/examples/<id>/`: no "On this page", no JSON-LD. */
export function exampleRoute(id: string, mdx: Mdx) {
  const { title, description } = examplePage(id)!.data;
  return {
    metadata: pageMetadata(site, { path: `/examples/${id}/`, heading: title, description: description ?? "" }),
    Page: () => <MdxPage mdx={mdx} title={title} description={description} md={`/examples/${id}.md`} toc={false} />,
  };
}

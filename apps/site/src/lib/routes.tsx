import { components } from "@brianhung/docs-ui/mdx";
import { articleLd, JsonLd, type Mdx, MdxPage, pageMetadata } from "@brianhung/docs-ui/server";
import { ComponentGrid } from "@/components/component-grid";
import { ComponentPreview } from "@/components/component-preview";
import { RegistryCss, RegistryInstall, RegistryNeeds } from "@/components/registry-install";
import { CssVariables } from "@/components/css-variables";
import { markdownTable } from "@/components/markdown-table";
import { PartCssVars } from "@/components/part-css-vars";
import { PartsData } from "@/components/parts-data";
import { PhraseTable } from "@/components/phrase-table";
import { PropsTable } from "@/components/props-table";
import { TokenTables } from "@/components/token-tables";
import { REPO, site } from "@/lib/site";
import { docPage } from "@/lib/source";

/** `/docs/<id>/`, with "On this page" and JSON-LD. */
export function docRoute(id: string, mdx: Mdx) {
  const { title, description } = docPage(id).data;
  const meta = { path: `/docs/${id}/`, heading: title, description: description ?? "" };
  return {
    metadata: pageMetadata(site, meta),
    // biome-ignore lint/correctness/noComponentHookFactories: made once, at the top of the page's generated route module
    Page: () => (
      <MdxPage
        mdx={mdx}
        title={title}
        description={description}
        md={`/docs/${id}.md`}
        components={{
          ...components,
          ...markdownTable,
          ComponentGrid,
          ComponentPreview,
          RegistryInstall,
          RegistryNeeds,
          RegistryCss,
          TokenTables,
          CssVariables,
          PartCssVars,
          PartsData,
          PhraseTable,
          PropsTable,
        }}
      >
        <JsonLd data={articleLd(site, meta, REPO)} />
      </MdxPage>
    ),
  };
}

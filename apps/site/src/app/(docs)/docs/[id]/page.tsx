import { DocsMain, PageHeader } from "@brianhung/docs-ui";
import { components } from "@brianhung/docs-ui/mdx";
import { articleLd, JsonLd, pageMetadata, tocItems } from "@brianhung/docs-ui/server";
import { notFound } from "next/navigation";
import { REPO, site } from "@/lib/site";
import { DOC_IDS, docPage } from "@/lib/source";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => DOC_IDS.map((id) => ({ id }));

const meta = (id: string) => {
  const page = docPage(id);
  return page && { path: `/docs/${id}/`, heading: page.data.title, description: page.data.description ?? "" };
};

export async function generateMetadata({ params }: Props) {
  return pageMetadata(site, meta((await params).id)!);
}

export default async function DocPage({ params }: Props) {
  const { id } = await params;
  const page = docPage(id);
  if (!page) notFound();
  const Content = page.data.body;
  return (
    <DocsMain toc={tocItems(page.data.toc)}>
      <JsonLd data={articleLd(site, meta(id)!, REPO)} />
      <PageHeader title={page.data.title} description={page.data.description} md={`/docs/${id}.md`} />
      <div className="mt-8 flex flex-col gap-4">
        <Content components={components} />
      </div>
    </DocsMain>
  );
}

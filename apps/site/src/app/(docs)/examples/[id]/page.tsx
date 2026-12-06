import { DocsMain, PageHeader } from "@brianhung/docs-ui";
import { components } from "@brianhung/docs-ui/mdx";
import { pageMetadata } from "@brianhung/docs-ui/server";
import { notFound } from "next/navigation";
import { site } from "@/lib/site";
import { EXAMPLE_IDS, examplePage } from "@/lib/source";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => EXAMPLE_IDS.map((id) => ({ id }));

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const page = examplePage(id)!;
  return pageMetadata(site, { path: `/examples/${id}/`, heading: page.data.title, description: page.data.description ?? "" });
}

export default async function ExamplePage({ params }: Props) {
  const { id } = await params;
  const page = examplePage(id);
  if (!page) notFound();
  const Content = page.data.body;
  return (
    <DocsMain>
      <PageHeader title={page.data.title} description={page.data.description} md={`/examples/${id}.md`} />
      <div className="mt-8 flex flex-col gap-4">
        <Content components={components} />
      </div>
    </DocsMain>
  );
}

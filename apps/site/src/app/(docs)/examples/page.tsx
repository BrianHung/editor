import { DocsMain, LinkCards, PageHeader } from "@brianhung/docs-ui";
import { pageMetadata } from "@brianhung/docs-ui/server";
import { REPO, site } from "@/lib/site";
import { EXAMPLES, examplePage } from "@/lib/source";

export const metadata = pageMetadata(site, { path: "/examples/", heading: "Examples", description: "Rich-text editor recipes to copy into your app." });

export default function Examples() {
  const cards = EXAMPLES.map((e) => ({ ...e, description: examplePage(e.id)?.data.summary ?? examplePage(e.id)?.data.description }));
  return (
    <DocsMain>
      <PageHeader title="Examples" description="Recipes and integrations to copy into your app." className="mb-8" />
      <LinkCards cards={[...cards, { title: "Source", href: REPO, description: "The packages, the registry and this site." }]} />
    </DocsMain>
  );
}

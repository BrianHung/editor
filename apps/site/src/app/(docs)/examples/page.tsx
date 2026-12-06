import { Card, CardAction, CardDescription, CardHeader, CardTitle, DocsMain, PageHeader } from "@brianhung/docs-ui";
import { pageMetadata } from "@brianhung/docs-ui/server";
import Link from "next/link";
import { SFArrowRight, SFArrowUpRight } from "@/components/arrows";
import { REPO, site } from "@/lib/site";
import { EXAMPLES, examplePage } from "@/lib/source";

export const metadata = pageMetadata(site, { path: "/examples/", heading: "Examples", description: "Rich-text editor recipes to copy into your app." });

const SOURCE = { title: "Source", href: REPO, description: "The packages, the registry and this site." };

export default function Examples() {
  const cards = [...EXAMPLES.map((e) => ({ ...e, description: examplePage(e.id)?.data.summary ?? examplePage(e.id)?.data.description })), SOURCE];
  return (
    <DocsMain>
      <PageHeader title="Examples" description="Recipes and integrations to copy into your app." className="mb-8" />
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((e) => {
          const external = e === SOURCE;
          const Anchor = external ? "a" : Link;
          return (
            <Anchor key={e.href} href={e.href} className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <Card className="h-full bg-background transition-colors group-hover:bg-accent/50">
                <CardHeader>
                  <CardTitle>{e.title}</CardTitle>
                  {e.description && <CardDescription>{e.description}</CardDescription>}
                  <CardAction>
                    {external ? (
                      <SFArrowUpRight size={12} className="text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    ) : (
                      <SFArrowRight size={12} className="text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    )}
                  </CardAction>
                </CardHeader>
              </Card>
            </Anchor>
          );
        })}
      </div>
    </DocsMain>
  );
}

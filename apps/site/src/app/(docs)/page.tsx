import { DocsMain, PageHeader } from "@brianhung/docs-ui";
import { JsonLd, pageMetadata, softwareLd } from "@brianhung/docs-ui/server";
import { SceneFonts } from "@/components/fonts";
import { homeComponents } from "@/components/home/components";
import { Hero } from "@/components/home/hero";
import { PACKAGE, REPO, site } from "@/lib/site";
import { tocOf } from "@/lib/routes";
import { homePage } from "@/lib/source";
import * as mdx from "../../../content/index.mdx?collection=docs";

const page = homePage();
const meta = {
  path: "/",
  heading: site.name,
  title: `${site.name} · Unstyled, composable rich-text editor for React`,
  description: page.data.description!,
};

export const metadata = pageMetadata(site, meta);

export default function Home() {
  const Content = mdx.default;
  return (
    <DocsMain toc={tocOf(mdx)}>
      <SceneFonts />
      <JsonLd
        data={softwareLd(site, meta, {
          package: PACKAGE,
          repo: REPO,
          language: "TypeScript",
          platform: "React",
          license: "https://opensource.org/licenses/MIT",
          author: { name: "Brian Hung", url: "https://www.brianhung.me/" },
        })}
      />
      <div className="flex flex-col gap-16">
        <div className="flex flex-col gap-6">
          <PageHeader title={page.data.title} description={page.data.description} md="/docs.md" />
          <Hero />
        </div>
        <Content components={homeComponents} />
      </div>
    </DocsMain>
  );
}

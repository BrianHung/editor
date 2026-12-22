import { DocsRoot } from "@brianhung/docs-ui/server";
import { Providers } from "@/components/providers";
import { SkipToContent } from "@/components/skip-to-content";
import { site } from "@/lib/site";
import "./globals.css";
// The stylesheets the pages' examples import, loaded once with the site's own. A page that brought
// one of its own would have it preloaded on every page that links to it, as Next prefetches the
// link, and the browser warns of a preload it never used.
import "@editor-components/math/katex.css";
import "@/registry/blocks/chatgpt-composer/chatgpt-composer.css";
import "@/registry/blocks/claude-composer/claude-composer.css";
import "@/registry/blocks/linear-issue/linear-issue.css";
import "@/registry/blocks/notion-page/notion-page.css";
import "@/registry/blocks/slack-composer/slack-composer.css";
import "@/pages/examples/token-look/look.css";

export { viewport } from "@brianhung/docs-ui/server";

/** The providers, after the skip link: the first thing in the page, before the header. */
function Body({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <SkipToContent />
      {children}
    </Providers>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <DocsRoot site={site} Providers={Body}>
      {children}
    </DocsRoot>
  );
}

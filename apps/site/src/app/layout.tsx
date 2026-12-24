import { DocsRoot } from "@brianhung/docs-ui/server";
import { Providers } from "@/components/providers";
import { SkipToContent } from "@/components/skip-to-content";
import { site } from "@/lib/site";
import "./globals.css";
// The stylesheets the pages' examples import, loaded once with the site's own: the same modules, so
// no page brings one of its own. A page that did would have it preloaded on every page that links to
// it, as Next prefetches the link, and the browser warns of a preload it never used. The text's sheet
// first, then each look's variables and text, then the scenes' chrome.
import "@editor-components/math/katex.css";
import "@/registry/editor.css";
import "@/registry/blocks/notion-page/notion.css";
import "@/registry/blocks/notion-page/notion-editor.css";
import "@/registry/blocks/linear-issue/linear.css";
import "@/registry/blocks/linear-issue/linear-editor.css";
import "@/registry/blocks/slack-composer/slack.css";
import "@/registry/blocks/slack-composer/slack-editor.css";
import "@/registry/blocks/claude-composer/claude.css";
import "@/registry/blocks/claude-composer/claude-editor.css";
import "@/registry/blocks/chatgpt-composer/chatgpt.css";
import "@/registry/blocks/chatgpt-composer/chatgpt-editor.css";
import "@/styles/scenes.css";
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

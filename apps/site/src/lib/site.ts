import type { SiteConfig } from "@brianhung/docs-ui";
import { READING_ORDER, SIDEBAR } from "./source";

export const SITE = "https://editor-components.brianhung.me";
export const NAME = "Editor Components";
/** What the site says the library is, in the home page's title and description. */
export const TAGLINE = "Composable rich-text editor for React";
export const PACKAGE = "@editor-components/react";
export const REPO = "https://github.com/BrianHung/editor";

export const site: SiteConfig = {
  name: NAME,
  url: SITE,
  nav: [
    { id: "docs", label: "Docs", href: "/" },
    { id: "gallery", label: "Gallery", href: "/gallery/" },
  ],
  github: REPO,
  npm: PACKAGE,
  sidebar: SIDEBAR,
  readingOrder: READING_ORDER,
  prompt: "Read {url} and help me add editor-components to my app.",
  themeKey: "demo:theme",
};

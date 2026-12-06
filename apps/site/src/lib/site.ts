import type { SiteConfig } from "@brianhung/docs-ui";
import { READING_ORDER, SIDEBAR } from "./source";

export const SITE = "https://editor-components.brianhung.me";
export const NAME = "Editor Components";
export const PACKAGE = "@editor-components/react";
export const REPO = "https://github.com/BrianHung/editor";

export const site: SiteConfig = {
  name: NAME,
  url: SITE,
  nav: [
    { id: "docs", label: "Docs", href: "/" },
    { id: "gallery", label: "Gallery", href: "/gallery/" },
    { id: "examples", label: "Examples", href: "/examples/" },
  ],
  github: REPO,
  npm: PACKAGE,
  sidebar: SIDEBAR,
  readingOrder: READING_ORDER,
  prompt: "Read {url} and help me add editor-components to my app.",
  wide: ["/gallery/"],
  themeKey: "demo:theme",
};

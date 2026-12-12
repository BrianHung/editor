import type { EmbedProvider } from "@editor-components/embed";

/**
 * Figma: design, prototype, FigJam and slides links, through Figma's embed page, 450px tall (drag
 * it taller). Pass it to `defineEmbed({ providers: [figma] })`.
 */
export const figma: EmbedProvider = {
  name: "figma",
  title: "Figma",
  match(url) {
    if (url.hostname.toLowerCase().replace(/^www\./, "") !== "figma.com") return null;
    const [, kind, key] = url.pathname.split("/");
    if (!kind || !["file", "design", "proto", "board", "slides"].includes(kind) || !key || !/^[\w-]+$/.test(key)) return null;
    // Figma's embed page takes the file's own link.
    const src = new URL("https://www.figma.com/embed");
    src.searchParams.set("embed_host", "share");
    src.searchParams.set("url", url.href);
    return { src: src.href, height: 450 };
  },
  sandbox: [
    // The canvas is a page of scripts.
    "allow-scripts",
    // It keeps Figma's own storage, so a file shared only with your team shows to someone signed in.
    "allow-same-origin",
    // "Open in Figma" opens a new tab.
    "allow-popups",
  ],
  allow: [
    // Presenting a prototype full screen.
    "fullscreen",
    // Copying a link or a layer's properties from the frame.
    "clipboard-write",
  ],
};

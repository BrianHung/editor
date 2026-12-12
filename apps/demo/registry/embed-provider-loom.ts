import type { EmbedProvider } from "@editor-components/embed";

/** Loom: `loom.com/share/<id>` and `loom.com/embed/<id>` recordings, 16:9. Pass it to `defineEmbed({ providers: [loom] })`. */
export const loom: EmbedProvider = {
  name: "loom",
  title: "Loom",
  match(url) {
    if (url.hostname.toLowerCase().replace(/^www\./, "") !== "loom.com") return null;
    const [, kind, id] = url.pathname.split("/");
    if ((kind !== "share" && kind !== "embed") || !id || !/^[\w-]+$/.test(id)) return null;
    return { src: `https://www.loom.com/embed/${id}`, aspectRatio: 16 / 9 };
  },
  sandbox: [
    // The player is a page of scripts.
    "allow-scripts",
    // It keeps Loom's own storage (a workspace's sign-in for private recordings); without it the player refuses to load.
    "allow-same-origin",
    // "Open in Loom" and links in comments open in a new tab.
    "allow-popups",
    // Casting to a screen, through the Presentation API.
    "allow-presentation",
  ],
  allow: [
    // The player's full-screen button.
    "fullscreen",
    // Popping the recording out over other windows.
    "picture-in-picture",
  ],
};

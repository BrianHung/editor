import type { EmbedProvider } from "@editor-components/embed";

/**
 * Vimeo: `vimeo.com/<id>`, unlisted `vimeo.com/<id>/<hash>`, channel and player links, played with
 * `dnt=1`, which asks Vimeo not to track the viewer. 16:9. Pass it to `defineEmbed({ providers: [vimeo] })`.
 */
export const vimeo: EmbedProvider = {
  name: "vimeo",
  title: "Vimeo",
  match(url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    // The video's id is the first number in the path: `/channels/staffpicks/76979871` too.
    const at = parts.findIndex((part) => /^\d+$/.test(part));
    if (at < 0) return null;
    const src = new URL(`https://player.vimeo.com/video/${parts[at]}`);
    // An unlisted video needs its hash, from `?h=` or the part after the id.
    const next = parts[at + 1];
    const hash = url.searchParams.get("h") ?? (next && /^[\da-f]+$/i.test(next) ? next : null);
    if (hash) src.searchParams.set("h", hash);
    src.searchParams.set("dnt", "1");
    return { src: src.href, aspectRatio: 16 / 9 };
  },
  sandbox: [
    // The player is a page of scripts.
    "allow-scripts",
    // It keeps Vimeo's own storage (quality, a private video's access); without it the player refuses to load.
    "allow-same-origin",
    // The title and "Watch on Vimeo" open in a new tab.
    "allow-popups",
    // Casting to a TV, through the Presentation API.
    "allow-presentation",
  ],
  allow: [
    // The player's full-screen button.
    "fullscreen",
    // Popping the video out over other windows.
    "picture-in-picture",
    // Videos with protected (DRM) content.
    "encrypted-media",
  ],
};

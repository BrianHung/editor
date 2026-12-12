import type { EmbedProvider } from "@editor-components/embed";

/** `1h2m3s`, `90s` or `90` as seconds. */
function seconds(value: string | null): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value);
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!parts?.[0]) return null;
  return Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
}

/**
 * YouTube: `watch?v=`, `youtu.be/`, `shorts/`, `live/` and `embed/` links, with their start time and
 * playlist, played from youtube-nocookie.com, which sets no cookies until the video plays. 16:9, and
 * 9:16 for a Short. Pass it to `defineEmbed({ providers: [youtube] })`.
 */
export const youtube: EmbedProvider = {
  name: "youtube",
  title: "YouTube",
  match(url) {
    const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    let id: string | null = null;
    let short = false;
    if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
    else if (host === "youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
      const [, first, second] = url.pathname.split("/");
      if (first === "watch") id = url.searchParams.get("v");
      else if (first === "shorts" || first === "live" || first === "embed" || first === "v") {
        id = second ?? null;
        short = first === "shorts";
      }
    }
    // A video's id is 11 characters; a channel (`/@name`) or a search isn't a video.
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const src = new URL(`https://www.youtube-nocookie.com/embed/${id}`);
    const start = seconds(url.searchParams.get("t") ?? url.searchParams.get("start"));
    if (start) src.searchParams.set("start", String(start));
    const list = url.searchParams.get("list");
    if (list && /^[\w-]+$/.test(list)) src.searchParams.set("list", list);
    return { src: src.href, aspectRatio: short ? 9 / 16 : 16 / 9 };
  },
  sandbox: [
    // The player is a page of scripts.
    "allow-scripts",
    // It keeps YouTube's own storage (volume, sign-in for private videos); without it the player refuses to load.
    "allow-same-origin",
    // "Watch on YouTube" and the links in the player open in a new tab.
    "allow-popups",
    // Casting to a TV, through the Presentation API.
    "allow-presentation",
  ],
  allow: [
    // The player's full-screen button.
    "fullscreen",
    // Popping the video out over other windows.
    "picture-in-picture",
    // Videos with protected (DRM) content, such as films.
    "encrypted-media",
  ],
};

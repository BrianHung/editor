import type { EmbedProvider } from "@editor-components/embed";

/**
 * Spotify: a track, album, playlist, episode, show or artist, in Spotify's player: 152px for one
 * track or episode, 352px for a list. Pass it to `defineEmbed({ providers: [spotify] })`.
 */
export const spotify: EmbedProvider = {
  name: "spotify",
  title: "Spotify",
  match(url) {
    if (url.hostname.toLowerCase() !== "open.spotify.com") return null;
    // `/intl-de/track/…` and `/embed/track/…` are the same track.
    const parts = url.pathname.split("/").filter((part) => part && !part.startsWith("intl-") && part !== "embed");
    const [kind, id] = parts;
    if (!kind || !["track", "album", "playlist", "episode", "show", "artist"].includes(kind) || !id || !/^\w+$/.test(id)) return null;
    // A track or an episode is one row; the others list theirs.
    return { src: `https://open.spotify.com/embed/${kind}/${id}`, height: kind === "track" || kind === "episode" ? 152 : 352 };
  },
  sandbox: [
    // The player is a page of scripts.
    "allow-scripts",
    // It keeps Spotify's own storage, so a signed-in listener hears whole tracks rather than previews.
    "allow-same-origin",
    // "Open in Spotify" opens a new tab.
    "allow-popups",
    // Playing on another device, through the Presentation API.
    "allow-presentation",
  ],
  allow: [
    // Protected (DRM) audio: Spotify's tracks won't play without it.
    "encrypted-media",
    // A podcast's video, full screen.
    "fullscreen",
  ],
};

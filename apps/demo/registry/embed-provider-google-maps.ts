import type { EmbedProvider } from "@editor-components/embed";

/**
 * Google Maps: a place, a search or a spot (`/maps/place/…`, `/maps/@lat,lng,zoom`, `?q=`), with no
 * API key, 400px tall. Short `maps.app.goo.gl` links don't say where they go, so they don't embed.
 * Pass it to `defineEmbed({ providers: [googleMaps] })`.
 */
export const googleMaps: EmbedProvider = {
  name: "google-maps",
  title: "Google Maps",
  match(url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const onMaps = host === "maps.google.com" || ((host === "google.com" || /^google\.[a-z.]+$/.test(host)) && url.pathname.startsWith("/maps"));
    if (!onMaps) return null;
    const src = new URL("https://www.google.com/maps");
    const place = /\/maps\/(?:place|search)\/([^/]+)/.exec(url.pathname)?.[1];
    const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/.exec(url.pathname);
    const query = url.searchParams.get("q") ?? url.searchParams.get("query");
    if (place) src.searchParams.set("q", decodeURIComponent(place.replace(/\+/g, " ")));
    else if (query) src.searchParams.set("q", query);
    else if (at) src.searchParams.set("q", `${at[1]},${at[2]}`);
    else return null;
    if (at?.[3]) src.searchParams.set("z", String(Math.round(Number(at[3]))));
    src.searchParams.set("output", "embed");
    return { src: src.href, height: 400 };
  },
  sandbox: [
    // The map is a page of scripts.
    "allow-scripts",
    // It keeps Google's own storage; without it the map loads blank.
    "allow-same-origin",
    // "View larger map" and directions open in a new tab.
    "allow-popups",
  ],
  allow: [
    // The map's full-screen button.
    "fullscreen",
  ],
};

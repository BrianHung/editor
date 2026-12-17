import { expect, test } from "vitest";
import { resolveEmbed } from "#internal";
// The registry's provider recipes, as an app copies them in.
import { codepen } from "../../../apps/demo/registry/embed-provider-codepen";
import { figma } from "../../../apps/demo/registry/embed-provider-figma";
import { googleMaps } from "../../../apps/demo/registry/embed-provider-google-maps";
import { loom } from "../../../apps/demo/registry/embed-provider-loom";
import { spotify } from "../../../apps/demo/registry/embed-provider-spotify";
import { vimeo } from "../../../apps/demo/registry/embed-provider-vimeo";
import { x } from "../../../apps/demo/registry/embed-provider-x";
import { youtube } from "../../../apps/demo/registry/embed-provider-youtube";

const recipes = [youtube, vimeo, loom, figma, codepen, googleMaps, spotify, x];
const src = (url: string) => resolveEmbed(url, recipes)?.src ?? null;

test("each recipe's links resolve to its player or embed page", () => {
  expect(src("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90");
  expect(src("youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  expect(resolveEmbed("https://youtube.com/shorts/dQw4w9WgXcQ", recipes)?.aspectRatio).toBe(9 / 16);
  expect(src("https://vimeo.com/76979871/abc123")).toBe("https://player.vimeo.com/video/76979871?h=abc123&dnt=1");
  expect(src("https://www.loom.com/share/0123abcd")).toBe("https://www.loom.com/embed/0123abcd");
  expect(src("https://www.figma.com/design/AbC123/My-file")).toMatch(/^https:\/\/www\.figma\.com\/embed\?embed_host=share&url=/);
  expect(src("https://codepen.io/someone/pen/xyzAB")).toBe("https://codepen.io/someone/embed/xyzAB?default-tab=result");
  expect(src("https://www.google.com/maps/place/Golden+Gate+Bridge/@37.8,-122.4,14z")).toBe(
    "https://www.google.com/maps?q=Golden+Gate+Bridge&z=14&output=embed",
  );
  expect(src("https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC")).toBe("https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC");
  expect(src("https://x.com/someone/status/1234567890")).toBe("https://platform.twitter.com/embed/Tweet.html?id=1234567890&dnt=true");
  // Not theirs, or not a video: no recipe takes it.
  expect(src("https://www.youtube.com/@someone")).toBeNull();
  expect(src("https://notyoutube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  expect(src("https://example.com/page")).toBeNull();
});

test("no recipe asks for what an embed may never have", () => {
  for (const recipe of recipes) {
    expect(
      recipe.sandbox.filter((token) => /top-navigation|modals|downloads/.test(token)),
      recipe.name,
    ).toEqual([]);
    expect(new Set(recipe.sandbox).size, recipe.name).toBe(recipe.sandbox.length);
  }
});

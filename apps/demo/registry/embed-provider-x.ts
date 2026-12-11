import type { EmbedProvider } from "@editor-components/embed";

/**
 * X (Twitter): a post (`x.com/<user>/status/<id>`), through X's own embed page with `dnt=true`, which
 * asks X not to track the reader. No script of X's runs in your page. 560px tall.
 * Pass it to `defineEmbed({ providers: [x] })`.
 */
export const x: EmbedProvider = {
  name: "x",
  title: "X",
  match(url) {
    const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host !== "x.com" && host !== "twitter.com" && host !== "mobile.twitter.com") return null;
    const id = /^\/\w+\/status(?:es)?\/(\d+)/.exec(url.pathname)?.[1];
    if (!id) return null;
    return { src: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`, height: 560 };
  },
  sandbox: [
    // The post is drawn by script.
    "allow-scripts",
    // It keeps X's own storage; without it the post doesn't load.
    "allow-same-origin",
    // The author, links and "Read more on X" open in a new tab.
    "allow-popups",
  ],
  // No `allow`: a post needs no features.
};

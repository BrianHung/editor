import type { EmbedProvider } from "@editor-components/embed";

/** CodePen: a pen (`codepen.io/<user>/pen/<id>`), showing its result, 400px tall. Pass it to `defineEmbed({ providers: [codepen] })`. */
export const codepen: EmbedProvider = {
  name: "codepen",
  title: "CodePen",
  match(url) {
    if (url.hostname.toLowerCase().replace(/^www\./, "") !== "codepen.io") return null;
    const [, user, kind, id] = url.pathname.split("/");
    if (!user || (kind !== "pen" && kind !== "embed") || !id || !/^[\w-]+$/.test(user) || !/^[\w-]+$/.test(id)) return null;
    return { src: `https://codepen.io/${user}/embed/${id}?default-tab=result`, height: 400 };
  },
  sandbox: [
    // A pen is someone's page of scripts: the point of embedding it.
    "allow-scripts",
    // It keeps CodePen's own storage, which the embed page needs to load the pen.
    "allow-same-origin",
    // "Edit on CodePen" and the pen's own links open in a new tab.
    "allow-popups",
    // A pen's forms submit, inside the frame.
    "allow-forms",
  ],
  // No `allow`: a pen gets no camera, microphone or full screen. Add what your pens need.
};

// The demos a page's MDX renders, and the looks and the gallery, are React components with state, so
// they run in the browser: this marks each as a client module without writing the directive into
// the file, whose text the page also shows (`@/pages/examples/<id>/demo.tsx?raw`).
module.exports = function useClient(source) {
  return /^\s*["']use client["']/.test(source) ? source : `"use client";\n${source}`;
};

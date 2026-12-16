// Whether a reader can install what the docs show yet. The pages that start a reader off say so
// through <PreRelease />, and scripts/check-release.ts holds the docs to what the registry answers.

import { version } from "./packages.ts";

export { version };

/**
 * Where the packages at `version` can be installed from: "npm" once every public package is
 * published there at that version, null until then. Flip it in the commit that publishes them;
 * `check-release.ts` fails while it says "npm" and npm lacks one.
 */
export const registry: "npm" | null = null;

/**
 * What the pages that start a reader off (the home page, Installation, Recipes, Registry) say about
 * it, in Markdown: the page shows it through <PreRelease />, its .md copy as written. Empty once published.
 */
export const preRelease = registry
  ? ""
  : `**Pre-release.** The \`@editor-components/*\` packages (\`${version}\`) aren't on the public npm registry yet, so the install commands on this site, and \`shadcn add\`, which runs them, fail for now. Until they are published, try the components in the [Gallery](/gallery/), or run them from [the repository](https://github.com/BrianHung/editor): clone it, then \`npm install\` and \`npm run dev\`.`;

// Where a reader installs what the docs show; scripts/check-release.ts holds the docs to what the registry answers.

import { version } from "./packages.ts";

export { version };

/**
 * Where the packages at `version` can be installed from: "npm" once every public package is
 * published there at that version, null until then. Flip it in the commit that publishes them;
 * `check-release.ts` fails while it says "npm" and npm lacks one.
 */
export const registry: "npm" | null = null;

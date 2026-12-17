// Writes @editor-components/react's content.css from base.css and each package's styles.css:
//
//   npm run build:css
//
// `npm run check` (scripts/check-css.mjs) fails when it is out of date.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { contentCss, root } from "./css.mjs";

const file = join(root, "packages/react/src/styles/content.css");
writeFileSync(file, contentCss());
console.log(`wrote ${file}`);

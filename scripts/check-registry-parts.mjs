// Fails when a registry part breaks shadcn/ui's contract for its parts (docs/api-conventions.md,
// "The registry"): every exported component that renders takes its element's props, `className`
// among them, and passes the rest on (`({ className, ...props }: React.ComponentProps<…>)`), and
// every `data-slot` it sets is named for its item and part: it starts with the item's name (a block's
// for its files, or the item a companion file belongs to: `block-menu-sections`' are `block-menu-…`)
// or with the part's own name in kebab case (`MediaToolbarButton`,
// `media-toolbar-button`), or it is a headless package's slot the part renders on purpose
// (`code-copy`, `toc-list`). A component that renders no element of its own (a provider, or a set
// of separate popups) is listed below with why. A component's classes use Tailwind's scale, as
// shadcn/ui's own files do: a utility with a pixel value (`gap-[6px]`) fails outside the blocks,
// which carry a product's measured look. Breakpoints and container queries (`max-[479px]:`) may.
// A popup never says `finalFocus={false}`, in a part, a block, a demo or a docs page: focus that was in
// it would be left on the page's body as it closes. It takes `useFinalFocus()` (editor-popover), which
// sends that focus back to the text and leaves focus that never left the text where it is.
// Outside the blocks, a doc comment (`/** … */`, what an editor shows for an export and a reader
// installs) says what a part does, never which product it copies: no "as Notion's".
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PRODUCTS } from "./rules.ts";

/** `file:Component` → why it takes no props of an element. */
const NO_ELEMENT = {
  "autocomplete-menu.tsx:Root": "a provider: the menu's state for the parts inside",
  "autocomplete-menu.tsx:Collection": "the list's rows from its options; renders no element",
  "block-handle.tsx:Root": "a provider: the handle's state for the parts inside",
  "blocks/claude-composer/claude-model-menu.tsx:ModelChoiceProvider": "a provider: the chosen model for the box",
  "blocks/linear-issue/linear-menus.tsx:LinearMenus": "the issue's three suggestion menus, each its own popup",
  "blocks/notion-page/notion-menus.tsx:NotionMenus": "the page's suggestion menus, each its own popup",
  "embed-controls.tsx:EmbedControls": "the toolbar and the picker, two popups",
  "image-controls.tsx:ImageControls": "the toolbar and the picker, two popups",
  "video-controls.tsx:VideoControls": "the toolbar and the picker, two popups",
  "page-editor.tsx:Controls": "the page's floating parts, each its own popup",
  "color-palette.tsx:StylePortal": "a provider: where the editor's popups portal to",
  "table-controls.tsx:TableControls": "the grips, bars and drop line, each its own popup",
  "diagram-viewer.tsx:DiagramActions": "two buttons for a header the host lays out; `className` styles each",
};

// a registry style's copies are their parts', checked there
const files = execFileSync("git", ["ls-files", "apps/demo/registry/**.tsx"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f && !/^apps\/demo\/registry\/styles\/[\w-]+\//.test(f));
// The slots the headless packages render, which a registry part may set on what it renders with one.
const packageSlots = new Set(
  // a node view's parts are named as `part("mention-label")` gives them their slot
  execFileSync("git", ["grep", "-ohE", '(data-slot"?[=:] ?|[^a-zA-Z]part\\()"[a-z-]+"', "--", ":(glob)packages/*/src/**"], { encoding: "utf8" })
    .split("\n")
    .map((line) => /"([a-z-]+)"/.exec(line)?.[1])
    .filter(Boolean),
);
const items = new Set(files.map((file) => file.slice("apps/demo/registry/".length).replace(/\.tsx$/, "")));
const kebab = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();

const problems = [];
for (const file of files) {
  const short = file.slice("apps/demo/registry/".length);
  const item = short.startsWith("blocks/") ? short.split("/")[1] : short.replace(/\.tsx$/, "");
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const functions = new Map();
  const exported = new Set();
  for (const node of source.statements) {
    const isExported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isFunctionDeclaration(node) && node.name) {
      functions.set(node.name.text, node);
      if (isExported) exported.add(node.name.text);
    } else if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) {
        if (!ts.isIdentifier(d.name) || !d.initializer) continue;
        const init = d.initializer;
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
          functions.set(d.name.text, init);
          if (isExported) exported.add(d.name.text);
        } else if (isExported && ts.isCallExpression(init) && init.expression.getText() === "Object.assign") {
          // A namespace of parts: `Object.assign(Root, { Item, … })`.
          for (const arg of init.arguments) {
            if (ts.isIdentifier(arg)) exported.add(arg.text);
            else if (ts.isObjectLiteralExpression(arg))
              for (const p of arg.properties)
                if (ts.isShorthandPropertyAssignment(p)) exported.add(p.name.text);
                else if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.initializer)) exported.add(p.initializer.text);
          }
        }
      }
    } else if (ts.isExportDeclaration(node) && !node.moduleSpecifier && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const e of node.exportClause.elements) if (!e.isTypeOnly) exported.add((e.propertyName ?? e.name).text);
    }
  }
  for (const name of exported) {
    const fn = functions.get(name);
    if (!fn || !/^[A-Z]/.test(name) || !/<[A-Za-z]/.test(fn.getText())) continue;
    if (`${short}:${name}` in NO_ELEMENT) continue;
    const param = fn.parameters[0];
    const passesProps = param && (ts.isIdentifier(param.name) || (ts.isObjectBindingPattern(param.name) && param.name.elements.some((e) => e.dotDotDotToken)));
    if (!passesProps) problems.push(`${file}: ${name} takes no element props; give it \`({ className, ...props }: React.ComponentProps<…>)\``);
  }
  for (const m of text.matchAll(/data-slot="([^"]+)"/g)) {
    const slot = m[1];
    const owner = [...functions.keys()].some((fn) => slot === kebab(fn) || slot.startsWith(`${kebab(fn)}-`));
    // A companion file's parts are its item's (`block-menu-sections`' are `block-menu-…`).
    const family = items.has(item.replace(/-[a-z]+$/, "")) ? item.replace(/-[a-z]+$/, "") : item;
    if (slot === item || slot.startsWith(`${family}-`) || owner || packageSlots.has(slot)) continue;
    problems.push(`${file}: data-slot="${slot}" isn't named for its item (${item}-…) or its part`);
  }
  if (short.startsWith("blocks/")) continue;
  for (const m of text.matchAll(/(?<![\w-])[\w:[\]=&>*@-]*-\[-?\d+(?:\.\d+)?px\](?!:)/g)) {
    if (/^(@|max-\[|min-\[)/.test(m[0])) continue;
    const line = text.slice(0, m.index).split("\n").length;
    problems.push(`${file}:${line}: \`${m[0]}\` is a pixel value; use Tailwind's scale (6px is \`1.5\`) or an --editor-* token`);
  }
}
// Products a part's doc never names, with the editors it might be compared to.
const named = new RegExp(`\\b(${[...PRODUCTS, "codemirror", "google docs", "wordgard", "tiptap", "lexical"].join("|")})\\b`, "i");
for (const file of execFileSync("git", ["ls-files", "apps/demo/registry/*.ts", "apps/demo/registry/*.tsx"], { encoding: "utf8" }).split("\n").filter(Boolean)) {
  // the looks name their products: their blocks, their styles and the styles' copies
  if (file.includes("/blocks/") || file.startsWith("apps/demo/registry/styles/")) continue;
  const text = readFileSync(file, "utf8");
  for (const doc of text.matchAll(/\/\*\*[\s\S]*?\*\//g)) {
    const found = named.exec(doc[0]);
    if (!found) continue;
    const line = text.slice(0, doc.index + found.index).split("\n").length;
    problems.push(`${file}:${line}: a doc comment names ${found[1]}; say what the part does`);
  }
}
const shown = ["apps/demo/registry/**.tsx", "apps/demo/src/**.tsx", "apps/site/content/**.mdx", "apps/site/src/**.tsx"];
for (const file of execFileSync("git", ["ls-files", ...shown], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean)) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/finalFocus=\{\s*false\s*\}/g)) {
    const line = text.slice(0, m.index).split("\n").length;
    problems.push(`${file}:${line}: \`finalFocus={false}\` leaves focus that was in the popup on the page's body; pass \`useFinalFocus()\``);
  }
}
for (const key of Object.keys(NO_ELEMENT))
  if (!files.includes(`apps/demo/registry/${key.split(":")[0]}`)) problems.push(`check-registry-parts: no file for ${key}`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`registry parts: ${files.length} files take their element's props and name their slots`);

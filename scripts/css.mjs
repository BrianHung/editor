// The editor's stylesheets and their cascade layers. Each package that draws something ships its own
// `styles.css`; `@editor-components/react` ships the tokens, the text (`base.css`), and
// `content.css`, which is every package's styles in one file, written from the parts by
// `npm run build:css`. Every rule is in a layer under `editor-components`, so an app's own unlayered
// CSS wins over all of them, and every file opens by declaring the layers' order, so the cascade is
// the same whichever file an app imports first.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYERS } from "../packages/react/scripts/layers.ts";
import { isEditorToken } from "../packages/react/src/styles/tokens.ts";
import { undeclaredTokens } from "./rules.ts";

export const root = fileURLToPath(new URL("..", import.meta.url));

export { LAYERS };

export const layerName = (layer) => `editor-components.${layer}`;

/** The statement every stylesheet opens with, as Biome formats it. */
export const ORDER = `@layer ${LAYERS.map(layerName).join(",\n  ")};`;

const styles = join(root, "packages/react/src/styles");

/** The packages that ship a `styles.css`, in layer order. */
export const featurePackages = () => LAYERS.filter((layer) => existsSync(join(root, "packages", layer, "src/styles.css")));

/**
 * Every stylesheet the packages ship, with the layer its rules are in (content.css's are in several):
 * `{ path, layer, part }`, where a part is a file content.css is written from.
 * theme.css is Tailwind's `@theme`, not rules; math's katex.css is KaTeX's own stylesheet.
 */
export function stylesheets() {
  return [
    { path: join(styles, "tokens.css"), layer: "tokens" },
    { path: join(styles, "base.css"), layer: "base", part: true },
    ...featurePackages().map((layer) => ({ path: join(root, "packages", layer, "src/styles.css"), layer, part: true })),
    { path: join(styles, "content.css"), layer: null },
  ];
}

const CONTENT_HEADER = `/*
 * Every package's styles in one file: @editor-components/react's base.css, then each package's
 * styles.css, each in its own layer under \`editor-components\`. Written by \`npm run build:css\`
 * from those files; edit them, not this one. An app that uses only some packages imports base.css
 * and their styles.css instead. Import after tokens.css.
 */`;

/** content.css: the parts' layers, after the order. */
export { isEditorToken, undeclaredTokens };

export function contentCss() {
  const parts = stylesheets().filter((sheet) => sheet.part);
  const bodies = parts.map(({ path }) => {
    const text = readFileSync(path, "utf8");
    const at = text.indexOf(ORDER);
    if (at < 0) throw new Error(`${path} doesn't open with the layers' order`);
    return text.slice(at + ORDER.length).trim();
  });
  return `${CONTENT_HEADER}\n${ORDER}\n\n${bodies.join("\n\n")}\n`;
}

/**
 * A stylesheet's tree: `{ type: "comment" | "statement" | "block" | "declaration", prelude, nodes }`.
 * Enough for the editor's own files: strings and comments are skipped, and a `;` or `{` inside
 * parentheses (a data URI) doesn't end anything.
 */
export function parseCss(text) {
  let i = 0;
  const skipString = () => {
    const quote = text[i++];
    while (i < text.length && text[i] !== quote) i += text[i] === "\\" ? 2 : 1;
    i++;
  };
  const parseList = (closing) => {
    const nodes = [];
    let start = i;
    let depth = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === "/" && text[i + 1] === "*") {
        const end = text.indexOf("*/", i + 2);
        if (text.slice(start, i).trim() === "") {
          nodes.push({ type: "comment", text: text.slice(i, end + 2) });
          i = end + 2;
          start = i;
        } else i = end + 2;
      } else if (ch === '"' || ch === "'") skipString();
      else if (ch === "(") depth++, i++;
      else if (ch === ")") depth--, i++;
      else if (depth === 0 && ch === ";") {
        const body = text.slice(start, i).trim();
        nodes.push(body.startsWith("@") ? { type: "statement", prelude: body } : declaration(body));
        i++;
        start = i;
      } else if (depth === 0 && ch === "{") {
        const prelude = text.slice(start, i).trim();
        i++;
        nodes.push({ type: "block", prelude, nodes: parseList(true) });
        start = i;
      } else if (depth === 0 && ch === "}") {
        if (!closing) throw new Error(`unmatched } at ${i}`);
        const rest = text.slice(start, i).trim();
        if (rest) nodes.push(declaration(rest));
        i++;
        return nodes;
      } else i++;
    }
    if (closing) throw new Error("unclosed {");
    if (text.slice(start).trim()) throw new Error(`trailing text: ${text.slice(start).trim().slice(0, 40)}`);
    return nodes;
  };
  const declaration = (body) => {
    const colon = body.indexOf(":");
    return { type: "declaration", property: body.slice(0, colon).trim(), value: body.slice(colon + 1).trim() };
  };
  return parseList(false);
}

/**
 * What is wrong with a stylesheet: it doesn't open with the layers' order, a rule sits outside a
 * layer (or in another file's layer), or it names a token the manifest doesn't declare.
 */
export function lintStylesheet(text, { layer }) {
  const problems = [];
  let nodes;
  try {
    nodes = parseCss(text);
  } catch (error) {
    return [`doesn't parse: ${error.message}`];
  }
  const top = nodes.filter((node) => node.type !== "comment");
  const first = top[0];
  const opens = first?.type === "statement" && first.prelude.replace(/\s+/g, " ") === ORDER.replace(/\s+/g, " ").slice(0, -1);
  if (!opens) problems.push("doesn't open with the layers' order (scripts/css.mjs's ORDER)");
  // Every package may put what a block's state says (folded, selected) in the last layer, `state`.
  const allowed = layer ? [layerName(layer), layerName("state")] : LAYERS.map(layerName);
  for (const node of opens ? top.slice(1) : top) {
    const name = node.type === "block" && /^@layer\s+(\S+)$/.exec(node.prelude)?.[1];
    if (!name) problems.push(`has \`${(node.prelude ?? node.property).slice(0, 60)}\` outside a layer`);
    else if (!allowed.includes(name)) problems.push(`puts rules in ${name}, not ${allowed.join(" or ")}`);
  }
  // Every selector on the editor's text leaves out an `unstyled` one (`data-unstyled`), so an app can
  // opt a text out of every stylesheet at once.
  const unscoped = (list) => {
    for (const node of list) {
      if (node.type !== "block") continue;
      if (!node.prelude.startsWith("@") && /\[data-slot="editor-content"\](?!:not\(\[data-unstyled\]\)|:where\(:not\(\[data-unstyled\]\)\))/.test(node.prelude))
        problems.push(`selects the text without leaving out [data-unstyled]: \`${node.prelude.replace(/\s+/g, " ").slice(0, 80)}\``);
      unscoped(node.nodes);
    }
  };
  unscoped(nodes);
  problems.push(
    ...undeclaredTokens(text, isEditorToken).map((name) => `names ${name}, which the token manifest (packages/react/src/styles/tokens.ts) doesn't declare`),
  );
  return problems;
}

/** The CSS files a package's manifest exports, by subpath. */
export function cssExports(manifest) {
  return Object.entries(manifest.exports ?? {}).filter(([, target]) => typeof target === "string" && target.endsWith(".css"));
}

export const packageDirs = () =>
  readdirSync(join(root, "packages"))
    .map((name) => join(root, "packages", name))
    .filter((dir) => existsSync(join(dir, "package.json")));

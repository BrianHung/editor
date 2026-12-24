// The editor's stylesheets and their cascade layers. The packages ship no CSS but the optional
// tokens (`@editor-components/react/tokens.css`, and theme.css for Tailwind's \`@theme\`); what
// editing needs the editor sets on its elements, and the text's look is the registry's. Every rule
// is in a layer under `editor-components`, so an app's own unlayered CSS wins over all of them, and
// every file opens by declaring the layers' order, so the cascade is the same whichever file an app
// imports first.
import { existsSync, readdirSync } from "node:fs";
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

/**
 * Every stylesheet the packages ship, with the layer its rules are in: `{ path, layer }`.
 * theme.css is Tailwind's `@theme`, not rules; math's katex.css is KaTeX's own stylesheet.
 */
export function stylesheets() {
  return [{ path: join(styles, "tokens.css"), layer: "tokens" }];
}

export { isEditorToken, undeclaredTokens };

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

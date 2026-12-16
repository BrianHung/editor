// The editor's stylesheets and their cascade layers. Each package that draws something ships its own
// `styles.css`; `@editor-components/react` ships the tokens, the text (`base.css`), the looks, and
// `content.css`, which is every package's styles in one file, written from the parts by
// `npm run build:css`. Every rule is in a layer under `editor-components`, so an app's own unlayered
// CSS wins over all of them, and every file opens by declaring the layers' order, so the cascade is
// the same whichever file an app imports first.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isEditorToken } from "../packages/react/src/styles/tokens.ts";
import { undeclaredTokens } from "./rules.ts";

export const root = fileURLToPath(new URL("..", import.meta.url));

/**
 * The layers, weakest first: the tokens, the text, each package's styles, then the looks. Packages
 * whose rules meet on the same element are in the order content.css had them in, so the later one
 * still wins: a selected block's tint (block-selection) gives way to a callout's own corners
 * (extensions), and media's rules to embed's.
 */
export const LAYERS = [
  "tokens",
  "base",
  "toc",
  "block-selection",
  "autocomplete",
  "extensions",
  "code-block",
  "mermaid",
  "collaboration",
  "mentions",
  "page",
  "table",
  "math",
  "media",
  "embed",
  "columns",
  "comments",
  "review",
  "message",
  "styles",
];

export const layerName = (layer) => `editor-components.${layer}`;

/** The statement every stylesheet opens with, as Biome formats it. */
export const ORDER = `@layer ${LAYERS.map(layerName).join(",\n  ")};`;

const styles = join(root, "packages/react/src/styles");
const LOOKS = ["notion", "linear", "slack", "claude", "chatgpt"];

/** The packages that ship a `styles.css`, in layer order. */
export const featurePackages = () => LAYERS.filter((layer) => existsSync(join(root, "packages", layer, "src/styles.css")));

/**
 * Every stylesheet the packages ship, with the layer its rules are in (content.css's are in several):
 * `{ path, layer, part }`, where a part is a file content.css is written from, held to tokens only.
 * theme.css is Tailwind's `@theme`, not rules; math's katex.css is KaTeX's own stylesheet.
 */
export function stylesheets() {
  return [
    { path: join(styles, "tokens.css"), layer: "tokens" },
    { path: join(styles, "shadcn.css"), layer: "tokens" },
    { path: join(styles, "base.css"), layer: "base", part: true },
    ...featurePackages().map((layer) => ({ path: join(root, "packages", layer, "src/styles.css"), layer, part: true })),
    ...LOOKS.map((look) => ({ path: join(styles, `${look}.css`), layer: "styles", look })),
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

// CSS's named colors, bar `transparent` and `currentColor`, which name no color of their own.
const NAMED = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue
  chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey
  darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray
  darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen
  fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki
  lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen
  lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime
  limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue
  mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive
  olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
  powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon seagreen seashell sienna silver skyblue
  slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke
  yellow yellowgreen canvas canvastext linktext visitedtext activetext buttonface buttontext buttonborder field fieldtext
  highlight highlighttext selecteditem selecteditemtext mark marktext graytext accentcolor accentcolortext`.split(/\s+/),
);
const COLOR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|light-dark)\(/i;
// Properties whose values are names that could share a color's (a font, a counter style, an animation).
const NOT_COLORS =
  /^(?:font|font-family|list-style|list-style-type|content|grid-area|grid-column|grid-template-columns|animation|animation-name|transition|transition-property|appearance|container-name)$/;

/** Removes each `name(...)` call, parentheses balanced. */
function removeCalls(value, name) {
  let out = value;
  for (let at = out.search(name); at >= 0; at = out.search(name)) {
    let depth = 0;
    let end = out.indexOf("(", at);
    for (; end < out.length; end++) {
      if (out[end] === "(") depth++;
      else if (out[end] === ")" && --depth === 0) break;
    }
    out = `${out.slice(0, at)} ${out.slice(end + 1)}`;
  }
  return out;
}

/** The color a declaration hard-codes, if any: one that isn't a token's value or a `var()`'s fallback. */
export function hardCodedColor({ property, value }) {
  if (property.startsWith("--") || NOT_COLORS.test(property)) return null;
  const bare = removeCalls(removeCalls(value.replace(/"[^"]*"|'[^']*'/g, ""), /\burl\(/i), /\bvar\(/i);
  const hex = bare.match(/#[0-9a-f]{3,8}\b/i);
  if (hex) return hex[0];
  const fn = bare.match(COLOR_FUNCTION);
  if (fn) return `${fn[0]}…)`;
  // A function's name (`tan()`) is no color.
  return (
    bare
      .replace(/[a-z-]+\(/gi, "(")
      .split(/[^a-z-]+/i)
      .find((word) => NAMED.has(word.toLowerCase())) ?? null
  );
}

/**
 * What is wrong with a stylesheet: it doesn't open with the layers' order, a rule sits outside a
 * layer (or in another file's layer), or, in a part, a declaration hard-codes a color.
 */
export function lintStylesheet(text, { layer, part = false, look }) {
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
  const allowed = layer ? [layerName(layer)] : LAYERS.map(layerName);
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
  if (part) {
    const walk = (list, selector) => {
      for (const node of list) {
        if (node.type === "block") walk(node.nodes, node.prelude.startsWith("@") ? selector : node.prelude);
        else if (node.type === "declaration") {
          const color = hardCodedColor(node);
          if (color) problems.push(`hard-codes ${color} in \`${node.property}\` (${selector.replace(/\s+/g, " ").slice(0, 80)}): give it a --editor-* token`);
        }
      }
    };
    walk(nodes, "");
  }
  if (look) problems.push(...lintLook(nodes, look));
  problems.push(
    ...undeclaredTokens(text, isEditorToken).map((name) => `names ${name}, which the token manifest (packages/react/src/styles/tokens.ts) doesn't declare`),
  );
  return problems;
}

/**
 * A look is tokens alone: inside its layer, only `.style-<id>` (or `.dark .style-<id>`, or
 * `[data-style=<id>]`) blocks, each setting --editor-* custom properties, in @media if need be, and the
 * @font-face rules its fonts name. Anything a look needs that tokens can't say yet is a new token, with
 * its default where the component reads it.
 */
function lintLook(nodes, look) {
  const problems = [];
  const roots = new Set([`.style-${look}`, `.dark .style-${look}`, `[data-style="${look}"]`, `.dark [data-style="${look}"]`]);
  const tokens = (list, where) => {
    for (const node of list) {
      if (node.type === "declaration" && !node.property.startsWith("--editor-"))
        problems.push(`sets \`${node.property}\` in \`${where}\`: a look sets --editor-* tokens alone`);
      else if (node.type === "block" && node.prelude.startsWith("@media")) tokens(node.nodes, where);
      else if (node.type === "block" || node.type === "statement")
        problems.push(`has \`${(node.prelude ?? "").replace(/\s+/g, " ").slice(0, 60)}\` in \`${where}\`: a look sets --editor-* tokens alone`);
    }
  };
  for (const node of nodes) {
    if (node.type !== "block" || !node.prelude.startsWith("@layer")) continue;
    for (const rule of node.nodes) {
      if (rule.type === "comment" || (rule.type === "block" && rule.prelude.startsWith("@font-face"))) continue;
      const selector = (rule.prelude ?? rule.property ?? "").replace(/\s+/g, " ").trim();
      if (rule.type !== "block" || !roots.has(selector))
        problems.push(`has \`${selector.slice(0, 80)}\`: a look's rules are its root, .style-${look}, setting --editor-* tokens`);
      else tokens(rule.nodes, selector);
    }
  }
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

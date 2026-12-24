// The looks' rules, read from each stylesheet's syntax tree (postcss). A look is shadcn's variables and
// --editor-* tokens on its root, then a few overrides, each under a line that says why, for what a
// token can't say. Each block's stylesheets (the look, `<id>.css`, and the block's own, `<block>.css`)
// fail when:
//
// - a rule is outside the look's layers: `editor-components.styles`, where the packages' layers order
//   it below the state a block is in (folded, selected), or `utilities`, where an override of a
//   registry part meets the part's own Tailwind classes;
// - a declaration says `!important`, which turns the layers' order around;
// - a color is written out anywhere but the variable block, a custom property set on a part included;
// - a declaration writes or reads Tailwind's private `--tw-*` variables: a part's shadow, ring,
//   leading or motion is its token or the property itself, never Tailwind's internals;
// - a selector reaches another look's block (`.cn-slack-…`, `.style-slack`) or a concern of the
//   base's: list markers, folding, the layout of the editor's blocks. Those are the packages', set
//   through tokens, so every look draws one marker per item and every fold hides what it folds;
// - an override follows no comment, or a look has more overrides than check-css-looks.json allows it.
//
// A token a look waits for, which tokens.ts doesn't have yet, is named in the config with the
// overrides that stand in for it; once tokens.ts has it, the stand-ins fail.
//
// The registry's comments say what a part does, never which product it copies: a comment that cites one
// fails, outside the looks' own files and the embed providers, where the product is the point. A look's
// name in a hook or class (`style-notion`, `.cn-slack-…`) is a name, not a citation.
// Each fixture in scripts/check-css-fixtures is one violation, which must fail.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import postcss from "postcss";
import ts from "typescript";
import selectorParser from "postcss-selector-parser";
import { ORDER, root } from "./css.mjs";
import { isEditorToken } from "../packages/react/src/styles/tokens.ts";

const config = JSON.parse(readFileSync(join(root, "scripts/check-css-looks.json"), "utf8"));
export const LOOKS = Object.keys(config.looks);
const blocksDir = join(root, "apps/demo/registry/blocks");

const LAYERS = ["editor-components.styles", "utilities"];
const COLOR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const HEX = /#[0-9a-f]{3,8}\b/i;
// CSS's named colors, but `transparent` and `currentColor`, which name no color of a look's own.
const NAMED = new Set(
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(
    " ",
  ),
);
// Properties whose words aren't colors: a typeface named Tan, an animation named teal.
const WORDS_NOT_COLORS =
  /^(font|font-family|content|quotes|animation|animation-name|transition|transition-property|will-change|grid|grid-area|grid-template-areas|counter-.*|list-style-type)$/;

/** The color a value writes out, if any: a hex, a color function or a named color, outside strings and urls. */
export function colorIn(property, value) {
  const bare = value.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""').replace(/url\([^)]*\)/gi, "url()");
  const hex = HEX.exec(bare);
  if (hex) return hex[0];
  const fn = COLOR_FUNCTION.exec(bare);
  if (fn) return `${fn[0]}…)`;
  if (WORDS_NOT_COLORS.test(property)) return null;
  for (const word of bare.toLowerCase().match(/(?<![-\w])[a-z]+(?![-\w(])/g) ?? []) if (NAMED.has(word)) return word;
  return null;
}

// The base's concerns. A look sets them through the tokens (`--editor-bullet-1`, `--editor-number-1`,
// `--editor-list-indent`, `--editor-list-marker-width`), never by a rule of its own.
/** Each selector's subject: its last compound, and inside a `:where()` or `:is()` there, that one's. */
const subjects = (selector) => {
  const out = [];
  const visit = (sel, pseudo) => {
    const nodes = sel.nodes;
    let i = nodes.length - 1;
    while (i >= 0 && nodes[i].type !== "combinator") i--;
    const compound = nodes.slice(i + 1);
    const own = compound.find((n) => n.type === "pseudo" && /^::?(before|after|marker)$/.test(n.value))?.value ?? pseudo;
    const inner = compound.filter((n) => n.type === "pseudo" && /^:(where|is)$/.test(n.value));
    const plain = compound
      .filter((n) => !inner.includes(n))
      .map(String)
      .join("");
    if (inner.length) for (const w of inner) for (const x of w.nodes) visit(x, own);
    out.push({ text: plain, pseudo: own });
  };
  selectorParser((root) => {
    for (const sel of root.nodes) visit(sel, undefined);
  }).processSync(selector);
  return out;
};
/** Whether a selector's subject is a list's marker: a `::marker`, the flat list's `.list-marker`, or an item's `::before`. */
const drawsMarker = (selector) =>
  subjects(selector).some(
    ({ text, pseudo }) => pseudo === "::marker" || /\.list-marker\b/.test(text) || (pseudo && /(^|[\s>+~])(li|ol|ul)\b/.test(text.replace(/\[[^\]]*\]/g, ""))),
  );
/** Whether a selector's subject is an element, not a pseudo-element. */
const elementSubject = (selector) => subjects(selector).some(({ pseudo }) => !pseudo);
const MARKER_PROPERTY = /^(list-style(-type|-position|-image)?|counter-(reset|increment|set))$/;
const FOLD_SELECTOR = /\[data-folded\b|\[hidden\b|\[data-collapsed\b/;
const CONTENT = /\[data-slot="?editor-content"?\]|\.ProseMirror\b|\[data-node=|\.prosemirror-flat-list\b/;
const LAYOUT_PROPERTY = /^(display|float|visibility|content-visibility|order|flex-direction|grid-template(-\w+)?|grid-(column|row)(-\w+)?|grid-area)$/;

const blockOf = (look) => config.looks[look].block;
/** Classes and attributes that name another look's block: its `cn-<look>-` hooks, its root, its helpers. */
const foreignIn = (selector, look) => {
  for (const other of LOOKS.filter((l) => l !== look)) {
    const re = new RegExp(`\\.(?:cn-${other}-[\\w-]*|style-${other}\\b|${other}-[\\w-]+)|\\[data-style="?${other}"?\\]`);
    const hit = re.exec(selector);
    if (hit) return hit[0];
  }
  return null;
};

const layerOf = (node) => {
  for (let p = node.parent; p; p = p.parent) if (p.type === "atrule" && p.name === "layer") return p.params;
  return null;
};
const inScope = (node, look) => {
  for (let p = node.parent; p; p = p.parent) if (p.type === "atrule" && p.name === "scope") return p.params.replace(/\s+/g, "") === `(.style-${look})`;
  return false;
};
const isKeyframes = (node) => {
  for (let p = node.parent; p; p = p.parent) if (p.type === "atrule" && /keyframes$/.test(p.name)) return true;
  return false;
};
/** The variable block: the look's root, setting only custom properties. */
const isVariableBlock = (rule, look) =>
  rule.parent.type === "atrule" &&
  rule.parent.name === "layer" &&
  rule.parent.params === "editor-components.styles" &&
  rule.selectors.every((s) => new RegExp(`^(?::where\\(\\.dark\\)\\s+)?\\.style-${look}(?::where\\(\\.dark,\\s*\\.dark \\*\\))?$`).test(s.trim())) &&
  rule.nodes.every((n) => n.type !== "decl" || n.prop.startsWith("--"));

/**
 * Whether an override is under a reason: a comment before it, with only other overrides between and
 * no blank line, which starts a group of its own. A rule in `@media` takes its block's reason.
 */
function hasReason(rule) {
  let node = rule;
  for (;;) {
    for (let prev = node.prev(); ; prev = prev.prev()) {
      if (/\n\s*\n/.test((prev ? prev.next() : node.parent.first)?.raws.before ?? "")) return false;
      if (!prev) break;
      if (prev.type === "comment") return true;
    }
    if (node.parent.type === "atrule" && /^(media|supports|container)$/.test(node.parent.name)) node = node.parent;
    else return false;
  }
}

/**
 * What is wrong with one of a look's stylesheets. `look` is its id; `pending` the tokens it waits for,
 * `{ token, selectors }`, whose stand-ins may set a base concern until the token exists.
 */
export function lintLook(text, { look, pending = [], structural = [] }) {
  const problems = [];
  let tree;
  try {
    tree = postcss.parse(text);
  } catch (error) {
    return [`doesn't parse: ${error.reason ?? error.message}`];
  }
  const top = tree.nodes.filter((n) => n.type !== "comment");
  const opens = top[0]?.type === "atrule" && top[0].name === "layer" && `@layer ${top[0].params};`.replace(/\s+/g, " ") === ORDER.replace(/\s+/g, " ");
  if (!opens) problems.push("doesn't open with the layers' order (scripts/css.mjs's ORDER)");
  for (const node of opens ? top.slice(1) : top) {
    const allowed =
      node.type === "atrule" &&
      ((node.name === "layer" && LAYERS.includes(node.params) && node.nodes) || /^(keyframes|font-face|counter-style|property)$/.test(node.name));
    if (!allowed)
      problems.push(
        `has \`${(node.selector ?? `@${node.name} ${node.params}`).replace(/\s+/g, " ").slice(0, 70)}\` outside the look's layers (${LAYERS.join(", ")})`,
      );
  }
  const stillPending = pending.filter((p) => !isEditorToken(p.token));
  for (const p of pending)
    if (isEditorToken(p.token)) problems.push(`waits for ${p.token}, which tokens.ts now has: set it, and drop the rules that stood in for it`);
  const standsIn = (selector) => stillPending.some((p) => p.selectors.some((s) => selector.includes(s)));

  const variableBlock = (decl) => decl.parent.type === "rule" && isVariableBlock(decl.parent, look);
  tree.walkDecls((decl) => {
    const tw = /^--tw-/.test(decl.prop) ? decl.prop : /var\(\s*(--tw-[\w-]+)/.exec(decl.value)?.[1];
    if (tw)
      problems.push(
        `\`${(decl.parent.selector ?? "").replace(/\s+/g, " ").slice(-60)} { ${decl.prop} }\` uses Tailwind's private ${tw}: set the part's token, or the property itself`,
      );
    for (const name of [decl.prop, ...[...decl.value.matchAll(/var\(\s*(--editor-[\w-]+)/g)].map((m) => m[1])])
      if (name.startsWith("--editor-") && !isEditorToken(name))
        problems.push(`names ${name}, which the token manifest (packages/react/src/styles/tokens.ts) doesn't declare`);
    if (decl.important) problems.push(`\`${decl.parent.selector ?? ""} { ${decl.prop} }\` says !important, which turns the layers' order around`);
    if (variableBlock(decl)) return;
    const color = colorIn(decl.prop.startsWith("--") ? "color" : decl.prop, decl.value);
    if (color)
      problems.push(`\`${(decl.parent.selector ?? "").replace(/\s+/g, " ").slice(-60)} { ${decl.prop} }\` writes out ${color}: name it in the variable block`);
  });

  let overrides = 0;
  tree.walkRules((rule) => {
    if (isKeyframes(rule)) return;
    const selector = rule.selector.replace(/\s+/g, " ");
    const short = selector.slice(0, 90);
    if (isVariableBlock(rule, look)) return;
    if (!LAYERS.includes(layerOf(rule) ?? "")) return; // reported above
    if (!inScope(rule, look)) problems.push(`\`${short}\` is outside \`@scope (.style-${look})\``);
    overrides++;
    const foreign = foreignIn(selector, look);
    if (foreign) problems.push(`\`${short}\` reaches another look's block (${foreign})`);
    const decls = rule.nodes.filter((n) => n.type === "decl");
    if (!standsIn(selector)) {
      if (drawsMarker(selector) || decls.some((d) => MARKER_PROPERTY.test(d.prop) || (d.prop === "content" && /\bcounters?\(/.test(d.value))))
        problems.push(`\`${short}\` draws list markers, which the base draws from --editor-bullet-* and --editor-number-*`);
      if (FOLD_SELECTOR.test(selector)) problems.push(`\`${short}\` restyles a folded or hidden block, which the base's state layer hides`);
      const layout = decls.find((d) => LAYOUT_PROPERTY.test(d.prop));
      if (layout && CONTENT.test(selector) && elementSubject(selector) && !structural.some((x) => selector.includes(x.match)))
        problems.push(`\`${short} { ${layout.prop} }\` lays out the editor's blocks, which the base does`);
    }
    if (!hasReason(rule)) problems.push(`\`${short}\` follows no comment: say why the override is there`);
  });
  return { problems, overrides };
}

/** Each block's stylesheets: its look and its own. */
export function lookSheets() {
  return LOOKS.flatMap((look) => {
    const dir = join(blocksDir, blockOf(look));
    return readdirSync(dir)
      .filter((f) => f.endsWith(".css"))
      .map((f) => ({ look, path: join(dir, f), name: `apps/demo/registry/blocks/${blockOf(look)}/${f}` }));
  });
}

// Names that are no English word match in any case; those that are (Notion, Word…) only as spelled.
const edge = (names) => `(?<![\\w./-])(?:${names})(?![\\w-])`;
const PRODUCTS = [
  new RegExp(edge("codemirror|wordgard|tiptap|chatgpt|claude|openai|anthropic|ckeditor|google docs|confluence|dropbox paper"), "gi"),
  new RegExp(edge("Notion|Slack|Linear|Lexical|Quill|Slate|Coda|Craft|Bear|Obsidian|Word|Apple Notes|Figma|Gmail"), "g"),
];

/** Each comment of a registry file, a script's or a stylesheet's. */
function commentsIn(file, text) {
  if (file.endsWith(".css")) {
    const found = [];
    postcss.parse(text).walkComments((c) => found.push({ line: c.source.start.line, text: c.text }));
    return found;
  }
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const seen = new Set();
  const found = [];
  const add = (ranges) => {
    for (const { pos, end } of ranges ?? [])
      if (!seen.has(pos)) {
        seen.add(pos);
        found.push({ line: source.getLineAndCharacterOfPosition(pos).line + 1, text: text.slice(pos, end) });
      }
  };
  const visit = (node) => {
    // JSX text is the page's words, where `//` isn't a comment.
    if (node.kind === ts.SyntaxKind.JsxText) return;
    add(ts.getLeadingCommentRanges(text, node.getFullStart()));
    add(ts.getTrailingCommentRanges(text, node.getEnd()));
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return found;
}

/** Each product a registry file's comments cite, by line. */
export function citedProducts(file, text) {
  return commentsIn(file, text).flatMap(({ line, text }) =>
    PRODUCTS.flatMap((pattern) => [...text.matchAll(pattern)]).map((match) => ({
      line: line + (text.slice(0, match.index).match(/\n/g)?.length ?? 0),
      name: match[0],
    })),
  );
}

/** The registry files whose comments must cite no product: all but the looks' blocks and the embed providers. */
function registryFiles() {
  return execFileSync("git", ["ls-files", "apps/demo/registry"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(tsx?|css)$/.test(f) && !f.startsWith("apps/demo/registry/blocks/") && !/\/embed-provider-[\w-]+\.ts$/.test(f));
}

/** Every problem with the looks, and with the fixtures (each must fail). */
export function lookProblems() {
  const problems = [];
  const counts = new Map();
  for (const sheet of lookSheets()) {
    const { problems: found, overrides } = lintLook(readFileSync(sheet.path, "utf8"), {
      look: sheet.look,
      pending: config.looks[sheet.look].pending,
      structural: config.looks[sheet.look].structural,
    });
    for (const p of found) problems.push(`${sheet.name}: ${p}`);
    counts.set(sheet.look, (counts.get(sheet.look) ?? 0) + overrides);
  }
  for (const [look, n] of counts) {
    const { maxOverrides } = config.looks[look];
    if (n > maxOverrides) problems.push(`${look}: ${n} overrides, more than the ${maxOverrides} check-css-looks.json allows it`);
  }
  const fixtures = join(root, "scripts/check-css-fixtures");
  for (const f of readdirSync(fixtures).filter((f) => f.endsWith(".css"))) {
    const look = "notion";
    const base = readFileSync(join(blocksDir, blockOf(look), `${look}.css`), "utf8");
    const before = lintLook(base, { look }).problems.length;
    const after = lintLook(`${base}\n${readFileSync(join(fixtures, f), "utf8")}`, { look }).problems.length;
    if (after <= before) problems.push(`scripts/check-css-fixtures/${f}: the violation passes; the lint must catch it`);
  }
  for (const file of registryFiles())
    for (const { line, name } of citedProducts(file, readFileSync(join(root, file), "utf8")))
      problems.push(`${file}:${line}: a comment cites ${name}; say what the part does instead`);
  for (const f of readdirSync(fixtures).filter((f) => /\.tsx?$/.test(f)))
    if (!citedProducts(f, readFileSync(join(fixtures, f), "utf8")).length)
      problems.push(`scripts/check-css-fixtures/${f}: the citation passes; the lint must catch it`);
  return { problems, counts };
}

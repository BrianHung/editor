// The looks, read from their syntax trees (postcss, TypeScript). A look is a registry style, as
// shadcn's are: its variables, the classes it gives the parts and the text, and the few rules no class can write.
//
// - `<look>.css` opens with its variables: shadcn's names, the editor's own (tokens.ts) and the
//   typefaces (`--font-sans`, `--font-mono`), on `.style-<look>`, light, and on
//   `.style-<look>:where(.dark, .dark *)`, dark, as shadcn's `.dark` switches a theme, in
//   `editor-components.styles`, each root saying its `color-scheme`. Its colors are written out here
//   and nowhere else: never as `light-dark()`, which follows `color-scheme` and not `.dark`. After them come
//   the look's rules, at most RULE_LINES lines, each under a comment that says why a class can't do
//   it (a pseudo-element of ProseMirror's, an element a plugin draws outside the text). None says
//   `!important`, reaches another look's block, or restyles a folded block, which the base's state layer hides.
// - `registry/styles/<look>.ts` gives each part it restyles its classes, by the part's `data-slot` or
//   `cn-*` hook (`npm run build:styles` writes its copies of the parts from it), and
//   `registry/styles/<look>/editor-text.ts`, the look's own copy of editor-text.ts, gives the text its
//   classes. Every hook is one a part has, and no class is
//   `!important` or sets a variable of Tailwind's own (`--tw-*`). Its classes, its block's and the
//   default text's set no physical side: left and right are start and end (`ps-`, `me-`, `start-`,
//   `border-s`, `rounded-ss`, four sides written out alike left and right), so a look laid out right to
//   left mirrors as it should.
//
// The registry's own parts, outside the looks, write out no color in a class, and no length past a
// hairline (a border's 2px): each comes from shadcn's variables or Tailwind's scale. A part's `!` only
// beats a position or size its primitive writes inline. Their comments
// say what a part does, never which product it copies: a comment that cites one fails, outside the
// looks' own files and the embed providers, where the product is the point.
// The text's classes (editor-text.ts, and each look's copy) read as a component's do: a line of them
// at a time, no longer than TEXT_LINE but for a data URL, and no `&&`, which only pads specificity,
// unless a comment just above says why.
// Each fixture in scripts/check-css-fixtures is one violation, which must fail: `vars-*.css` and
// `rule-*.css` are added to Notion's sheet, `style-*.ts` replaces its classes, `part-*.tsx` is a
// registry part, `cites-*.tsx` a registry comment, `block-*.tsx` a look's block file, `text-*.ts` the text's classes.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import postcss from "postcss";
import ts from "typescript";
import { ORDER, root } from "./css.mjs";
import { isEditorToken } from "../packages/react/src/styles/tokens.ts";

const config = JSON.parse(readFileSync(join(root, "scripts/check-css-looks.json"), "utf8"));
export const LOOKS = Object.keys(config.looks);
const registry = join(root, "apps/demo/registry");
const blockOf = (look) => config.looks[look].block;

/** shadcn's variables, as its themes set them, and Tailwind's typefaces. */
const SHADCN = new Set(
  [
    "background foreground card card-foreground popover popover-foreground primary primary-foreground secondary secondary-foreground",
    "muted muted-foreground accent accent-foreground destructive destructive-foreground border input ring radius",
    "chart-1 chart-2 chart-3 chart-4 chart-5 sidebar sidebar-foreground sidebar-primary sidebar-primary-foreground",
    "sidebar-accent sidebar-accent-foreground sidebar-border sidebar-ring font-sans font-mono font-serif",
  ]
    .join(" ")
    .split(" ")
    .map((name) => `--${name}`),
);
export const isLookVariable = (name) => SHADCN.has(name) || isEditorToken(name);

// In a class `_` is a space, so a color's edges are anything but a letter, a digit or `-`. A
// relative color made from a variable (`oklch(from var(--x) …)`) names that variable.
const COLOR_FUNCTION = /(?<![a-z-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|light-dark)\((?![\s_]*from[\s_]+var\()/i;
const HEX = /#[0-9a-f]{3,8}(?![0-9a-z])/i;
/** The color a value writes out, if any: a hex or a color function, outside strings and urls. */
export function colorIn(value) {
  const bare = value.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""').replace(/url\([^)]*\)/gi, "url()");
  return HEX.exec(bare)?.[0] ?? (COLOR_FUNCTION.exec(bare) ? `${COLOR_FUNCTION.exec(bare)[0]}…)` : null);
}

const inKeyframes = (node) => {
  for (let p = node.parent; p; p = p.parent) if (p.type === "atrule" && /keyframes$/.test(p.name)) return true;
  return false;
};
const opensWithOrder = (tree) => {
  const first = tree.nodes.find((n) => n.type !== "comment");
  return first?.type === "atrule" && first.name === "layer" && `@layer ${first.params};`.replace(/\s+/g, " ") === ORDER.replace(/\s+/g, " ");
};
const short = (selector) => selector.replace(/\s+/g, " ").slice(0, 90);
const parse = (text) => {
  try {
    return postcss.parse(text);
  } catch (error) {
    return error;
  }
};

/** The most lines a look's own rules may take: the rest of a look is its variables and its classes. */
export const RULE_LINES = 40;

const scoped = (rule, look) => {
  for (let p = rule.parent; p; p = p.parent) if (p.type === "atrule" && p.name === "scope") return p.params.replace(/\s+/g, "") === `(.style-${look})`;
  return false;
};
/** Whether a rule follows a comment, with only other rules between and no blank line. */
function hasReason(rule) {
  for (let prev = rule.prev(), node = rule; ; node = prev, prev = prev.prev()) {
    if (/\n\s*\n/.test(node.raws.before ?? "")) return false;
    if (!prev) return rule.parent.type === "atrule" && rule.parent.name !== "layer" ? hasReason(rule.parent) : false;
    if (prev.type === "comment") return true;
  }
}

/** What is wrong with a look's sheet, `<look>.css`; and how many lines its own rules take. */
export function lintLook(text, look) {
  const tree = parse(text);
  if (tree instanceof Error) return { problems: [`doesn't parse: ${tree.reason ?? tree.message}`], lines: 0 };
  const problems = [];
  let lines = 0;
  if (!opensWithOrder(tree)) problems.push("doesn't open with the layers' order (scripts/css.mjs's ORDER)");
  const root = new RegExp(`^(?:\\.style-${look}|\\.style-${look}:where\\(\\.dark,\\s*\\.dark \\*\\)|:where\\(\\.dark\\)\\s+\\.style-${look})$`);
  const others = LOOKS.filter((l) => l !== look);
  const isRoot = (rule) => rule.selectors.every((s) => root.test(s.trim()));
  tree.walkAtRules((at) => {
    if (at.name === "layer" && at.nodes && at.params !== "editor-components.styles")
      problems.push(`has \`@layer ${at.params}\`: a look's variables and rules are in editor-components.styles`);
    if (at.name === "font-face") {
      lines += at.toString().split("\n").length;
      if (!hasReason(at)) problems.push("has an `@font-face` that follows no comment: say what it is for");
    }
  });
  tree.walkRules((rule) => {
    if (inKeyframes(rule)) return;
    if (isRoot(rule)) {
      for (const decl of rule.nodes.filter((n) => n.type === "decl")) {
        if (decl.prop === "color-scheme") continue;
        if (!decl.prop.startsWith("--")) problems.push(`\`${decl.prop}\` on the look's root isn't a variable: a part's look is its classes`);
        else if (!isLookVariable(decl.prop)) problems.push(`sets ${decl.prop}, which is neither shadcn's nor the editor's (tokens.ts)`);
        if (/light-dark\(/i.test(decl.value))
          problems.push(
            `sets ${decl.prop} with light-dark(), which follows color-scheme, not .dark: put the dark value on .style-${look}:where(.dark, .dark *)`,
          );
      }
      return;
    }
    // a look's own rule, which no class can write
    lines += rule.toString().split("\n").length;
    if (!hasReason(rule))
      problems.push(`\`${short(rule.selector)}\` follows no comment: say why a class can't do it, or make it classes in registry/styles/${look}.ts`);
    if (!rule.selectors.every((s) => s.includes(`.style-${look}`)) && !scoped(rule, look))
      problems.push(`\`${short(rule.selector)}\` isn't under .style-${look}`);
    for (const other of others)
      if (new RegExp(`\\.(?:cn-${other}-|style-${other}\\b)`).test(rule.selector)) problems.push(`\`${short(rule.selector)}\` reaches ${other}'s block`);
    if (/\[data-folded\b|\[hidden\b|\[data-collapsed\b/.test(rule.selector))
      problems.push(`\`${short(rule.selector)}\` restyles a folded or hidden block, which the base's state layer hides`);
    for (const decl of rule.nodes.filter((n) => n.type === "decl"))
      if (decl.prop.startsWith("--") && !isLookVariable(decl.prop))
        problems.push(`\`${short(rule.selector)}\` sets ${decl.prop}, which is neither shadcn's nor the editor's`);
  });
  tree.walkDecls((decl) => {
    if (decl.important) problems.push(`\`${decl.prop}\` says !important, which turns the layers' order around`);
    if (/var\(\s*--tw-/.test(decl.value) || /^--tw-/.test(decl.prop)) problems.push(`\`${decl.prop}\` reads or sets Tailwind's private variables`);
  });
  if (lines > RULE_LINES) problems.push(`its own rules take ${lines} lines, past ${RULE_LINES}: the rest are classes in registry/styles/${look}.ts`);
  return { problems, lines };
}

/** Every class a registry file writes: its string literals, split. */
function classesIn(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      for (const c of node.text.split(/\s+/)) if (c) out.push({ line, c });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}
/**
 * A class's problem, if any: `!important`, Tailwind's private variables, and a color, for a part or a
 * look; and for a part a length past a hairline.
 */
const PHYSICAL =
  /^(?:(?:pl|pr|ml|mr|left|right|scroll-pl|scroll-pr|scroll-ml|scroll-mr)-|(?:border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br)(?:-|$)|(?:text|float|clear)-(?:left|right)$|\[(?:(?:padding|margin|border|scroll-padding|scroll-margin)-(?:left|right)|left|right|border-(?:top|bottom)-(?:left|right)-radius)[:-]|\[(?:float|clear|text-align):(?:left|right)\])/;
/** A value's parts at the top level: `0_auto_calc(1px_+_2px)` is three. */
const partsOf = (value) => {
  const parts = [""];
  for (let i = 0, depth = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "_" && depth === 0) parts.push("");
    else parts[parts.length - 1] += ch;
  }
  return parts.filter(Boolean);
};
/**
 * The physical side a class sets, left or right, when right-to-left text would want it mirrored. A
 * class whose variant names the side (`data-[side=left]:`, a cell's `selection-edge~=right`) keys it to
 * that side on purpose; prosemirror-tables draws its column resize handle on a cell's right edge in
 * either direction, so the handle's class follows it.
 */
export function physicalSide(c, utility) {
  const variants = c.slice(0, c.length - utility.length);
  if (/\b(?:left|right)\b/.test(variants) || /column-resize-handle/.test(variants)) return null;
  const u = utility.replace(/^!|!$/g, "").replace(/^-/, "");
  if (PHYSICAL.test(u)) return u;
  const box = /^(?:p|m|inset|scroll-p|scroll-m|border|\[(?:padding|margin|inset|border-width):)-?\[?([^\]]*)\]$/.exec(u);
  const four = box && partsOf(box[1].replace(/^(?:padding|margin|inset|border-width):/, ""));
  if (four?.length === 4 && four[1] !== four[3]) return u;
  const radius = /^(?:rounded-\[|\[border-radius:)([^\]]*)\]$/.exec(u);
  const corners = radius && partsOf(radius[1]);
  if (corners && corners.length > 1) {
    const [tl, tr = tl, br = tl, bl = tr] = corners;
    if (tl !== tr || bl !== br) return u;
  }
  return null;
}

/** A class's utility, its variants (`hover:`, `min-[640px]:`, `[&_svg]:`) aside. */
function utilityOf(c) {
  let utility = c;
  for (let i = 0, depth = 0; i < c.length; i++) {
    if (c[i] === "[" || c[i] === "(") depth++;
    else if (c[i] === "]" || c[i] === ")") depth--;
    else if (c[i] === ":" && depth === 0) utility = c.slice(i + 1);
  }
  return utility;
}

export function classProblem(c, { part, look = false }) {
  const utility = utilityOf(c);
  // a part's `!` beats a position or size its primitive writes inline (Base UI's arrow, Mermaid's svg), as shadcn's do
  if (/^!(?=[a-z[(-])|(?<=[\w\])])!$/.test(utility) && !(part && /^-?(top|right|bottom|left|max-w|max-h)-/.test(utility.replace(/^!/, ""))))
    return "is !important";
  if (/--tw-/.test(c)) return "sets or reads Tailwind's private variables";
  if (!part && !look) return null;
  // the class's every arbitrary value, its variants' included (`[&_svg]:`, `data-[x]:`), as a color in any is one
  const color = colorIn([...c.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]).join(" "));
  if (color) return `writes out a color (${color}): name a variable${look ? " (apps/demo/scripts/look-colors.mjs)" : ""}`;
  if (look) {
    const side = physicalSide(c, utility);
    if (side)
      return `sets a physical side (${side}): use start and end (ps-, me-, start-, border-s-, rounded-s-, text-start), so it follows right-to-left text`;
  }
  if (!part) return null;
  const arbitrary = [...utility.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]).join(" ");
  if (!arbitrary) return null;
  const big = [...arbitrary.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px\b/g)].find((m) => Number(m[1]) > 2);
  if (big) return `writes out ${big[0]}: use Tailwind's scale (--spacing(n)) or a variable`;
  return null;
}

let hookSet;
/** The hooks the registry's parts carry: each `data-slot` value and `cn-*` class. */
function registryHooks() {
  if (hookSet) return hookSet;
  const hooks = new Set();
  hookSet = hooks;
  for (const file of execFileSync("git", ["ls-files", "apps/demo/registry"], { cwd: root, encoding: "utf8" }).split("\n")) {
    if (!/\.tsx?$/.test(file) || file.startsWith("apps/demo/registry/styles/")) continue;
    const text = readFileSync(join(root, file), "utf8");
    for (const m of text.matchAll(/data-slot[=:]\s*["']([\w-]+)["']/g)) hooks.add(m[1]);
    for (const m of text.matchAll(/(?<![\w-])(cn-[\w-]+)/g)) hooks.add(m[1]);
  }
  return hooks;
}

/** What is wrong with a look's classes, `registry/styles/<look>.ts`. */
export function lintStyleMap(file, text, hooks) {
  const problems = [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const exported = source.statements.find((s) => ts.isExportAssignment(s));
  let map = exported?.expression;
  while (map && (ts.isSatisfiesExpression(map) || ts.isAsExpression(map) || ts.isParenthesizedExpression(map))) map = map.expression;
  if (!map || !ts.isObjectLiteralExpression(map)) return ['doesn\'t export its classes as an object: `export default { hook: "classes" }`'];
  for (const p of map.properties) {
    if (!ts.isPropertyAssignment(p) || !(ts.isStringLiteral(p.initializer) || ts.isNoSubstitutionTemplateLiteral(p.initializer))) {
      problems.push(`has \`${p.getText(source).slice(0, 40)}\`: each entry is a hook and a string of classes`);
      continue;
    }
    const hook = ts.isStringLiteral(p.name) || ts.isIdentifier(p.name) ? p.name.text : p.name.getText(source);
    if (!hooks.has(hook)) problems.push(`restyles ${hook}, which no registry part carries`);
    for (const c of p.initializer.text.split(/\s+/).filter(Boolean)) {
      const problem = classProblem(c, { part: false, look: true });
      if (problem) problems.push(`${hook}: \`${c}\` ${problem}`);
    }
  }
  return problems;
}

/**
 * The registry's own parts: every file but the looks' (their blocks, their classes and the copies), and
 * the text's classes (editor-text.ts), which are the text's measured sizes, as editor.css's rules are
 * (lookFiles holds its colors to the looks' rule).
 */
const partFiles = () =>
  execFileSync("git", ["ls-files", "apps/demo/registry"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter(
      (f) =>
        /\.tsx?$/.test(f) &&
        !/^apps\/demo\/registry\/(blocks|styles)\//.test(f) &&
        !/\/embed-provider-[\w-]+\.ts$/.test(f) &&
        f !== "apps/demo/registry/editor-text.ts",
    );

/** The text's classes: the default look's, and each look's own copy. */
const textFiles = () => [
  "apps/demo/registry/editor-text.ts",
  ...LOOKS.map((look) => `apps/demo/registry/styles/${look}/editor-text.ts`).filter((f) => existsSync(join(root, f))),
];

/** The files whose classes are a look's besides its map: each look's block, and the text's. */
const lookFiles = () => [
  ...execFileSync("git", ["ls-files", "apps/demo/registry/blocks"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.tsx?$/.test(f)),
  ...textFiles(),
];

/** The longest line the text's classes take. */
export const TEXT_LINE = 120;

/** What is wrong with the text's classes: a line past TEXT_LINE, or `&&` with no reason above it. */
export function lintText(file, text) {
  const lines = text.split("\n");
  return lines.flatMap((line, i) => {
    if (line.length > TEXT_LINE + 15 && !/url\(/.test(line)) return [`${file}:${i + 1}: a line of ${line.length} characters: break it`];
    const strings = [...line.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    if (strings.some((c) => c.includes("&&")) && !/^\s*\/\//.test(lines[i - 1] ?? ""))
      return [`${file}:${i + 1}: \`&&\` pads specificity: say why in a comment above, or drop it`];
    return [];
  });
}

/** A look's classes in a source file: a class (one with an arbitrary value) that writes out a color. A palette's
 * data (`light-dark(rgb(…), …)`, an avatar's `#e16259`) is no class, and stays. */
export function lintLookFile(file, text) {
  return classesIn(file, text).flatMap(({ line, c }) => {
    // every class for its sides; one with an arbitrary value for the rest
    const side = /\[[^\]]*\]/.test(c) ? null : physicalSide(c, utilityOf(c));
    const problem = side
      ? `sets a physical side (${side}): use start and end, so it follows right-to-left text`
      : /\[[^\]]*\]/.test(c) && classProblem(c, { part: false, look: true });
    return problem ? [`${file}:${line}: \`${c.slice(0, 120)}\` ${problem}`] : [];
  });
}

/** What is wrong with a registry part's classes. */
export function lintPart(file, text) {
  return classesIn(file, text).flatMap(({ line, c }) => {
    const problem = classProblem(c, { part: true });
    return problem ? [`${file}:${line}: \`${c}\` ${problem}`] : [];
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

/** The registry files whose comments must cite no product: all but the looks' and the embed providers. */
const citingFiles = () =>
  execFileSync("git", ["ls-files", "apps/demo/registry", "apps/demo/registry/editor.css"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(tsx?|css)$/.test(f) && !/^apps\/demo\/registry\/(blocks|styles)\//.test(f) && !/\/embed-provider-[\w-]+\.ts$/.test(f));

const sheetsOf = (look) => ({ sheet: join(registry, "blocks", blockOf(look), `${look}.css`), classes: join(registry, "styles", `${look}.ts`) });
const rel = (path) => path.slice(root.length);

/** Every problem with the looks and the registry's parts, and with the fixtures (each must fail); the lines each look's own rules take. */
export function lookProblems() {
  const problems = [];
  const own = new Map();
  const hooks = registryHooks();
  for (const look of LOOKS) {
    const { sheet, classes } = sheetsOf(look);
    for (const [path, lint] of [
      [sheet, (t) => lintLook(t, look).problems],
      [classes, (t) => lintStyleMap(classes, t, hooks)],
    ]) {
      if (!existsSync(path)) {
        problems.push(`${rel(path)}: missing; a look is its sheet and its classes`);
        continue;
      }
      for (const p of lint(readFileSync(path, "utf8"))) problems.push(`${rel(path)}: ${p}`);
    }
    if (existsSync(sheet)) own.set(look, lintLook(readFileSync(sheet, "utf8"), look).lines);
  }
  for (const file of partFiles()) problems.push(...lintPart(file, readFileSync(join(root, file), "utf8")));
  for (const file of lookFiles()) problems.push(...lintLookFile(file, readFileSync(join(root, file), "utf8")));
  for (const file of textFiles()) problems.push(...lintText(file, readFileSync(join(root, file), "utf8")));
  for (const file of citingFiles())
    for (const { line, name } of citedProducts(file, readFileSync(join(root, file), "utf8")))
      problems.push(`${file}:${line}: a comment cites ${name}; say what the part does instead`);

  const fixtures = join(root, "scripts/check-css-fixtures");
  const notion = sheetsOf("notion");
  const read = (f) => readFileSync(join(fixtures, f), "utf8");
  const sheetFails = (f) => {
    const base = readFileSync(notion.sheet, "utf8");
    return lintLook(`${base}\n${read(f)}`, "notion").problems.length > lintLook(base, "notion").problems.length;
  };
  const fails = {
    vars: sheetFails,
    rule: sheetFails,
    style: (f) => lintStyleMap(f, read(f), hooks).length > 0,
    part: (f) => lintPart(f, read(f)).length > 0,
    cites: (f) => citedProducts(f, read(f)).length > 0,
    block: (f) => lintLookFile(f, read(f)).length > 0,
    text: (f) => lintText(f, read(f)).length > 0,
  };
  for (const f of readdirSync(fixtures)) {
    const kind = /^(vars|rule|style|part|cites|block|text)-/.exec(f)?.[1];
    if (!kind) problems.push(`scripts/check-css-fixtures/${f}: name it vars-, rule-, style-, part-, cites-, block- or text-, for what it breaks`);
    else if (!fails[kind](f)) problems.push(`scripts/check-css-fixtures/${f}: the violation passes; the lint must catch it`);
  }
  return { problems, own };
}

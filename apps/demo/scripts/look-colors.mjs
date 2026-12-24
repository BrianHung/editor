// Names a look's colors: each color written out in a look's classes becomes the nearest of the look's
// variables, so the look is its variables plus structure and a variable set once recolors it.
//
//   node apps/demo/scripts/look-colors.mjs [look…] [--write] [--report]
//
// A look's variables are the colors its sheet (`blocks/<block>/<look>.css`) sets on `.style-<look>`,
// light, and on `.style-<look>:where(.dark, .dark *)`, dark: shadcn's names and `--editor-selected`.
// A measured color is matched, in each scheme, to a variable at an alpha (`text-foreground/45`), both
// drawn over the look's background and compared in OKLab. One variable that fits both schemes is one
// class; otherwise the dark scheme gets its own (`dark:`), so the light and the dark color each come
// from a variable. A color inside a longer value (a shadow, a border) becomes `var(--x)` or
// `--alpha(var(--x)/n%)`. With `--write` it rewrites the look's classes (`registry/styles/<look>.ts`)
// and its block's files, and for `default`, the registry's own text (editor-text.ts) against the app's
// shadcn theme; without it, it prints what it would change. `--report` lists each color and
// how far its variable is from it.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import ts from "typescript";
import { chroma, deltaE, over, parseColor } from "./colors.mjs";

const registry = fileURLToPath(new URL("../registry/", import.meta.url));
export const BLOCKS = { notion: "notion-page", linear: "linear-issue", slack: "slack-composer", claude: "claude-composer", chatgpt: "chatgpt-composer" };

/** `value` with each `light-dark(a, b)` (nested too) as its half for `scheme`, each half passed through `each`. */
export function halfOf(value, scheme, each = (half) => half) {
  const at = value.indexOf("light-dark(");
  if (at < 0) return value;
  let depth = 0;
  let end = at + "light-dark".length;
  do depth += value[end] === "(" ? 1 : value[end] === ")" ? -1 : 0;
  while (depth && ++end < value.length);
  const pair = lightDark(value.slice(at, end + 1));
  if (!pair) return value;
  const half = halfOf(scheme === "light" ? pair[0] : pair[1], scheme, each);
  return value.slice(0, at) + each(half) + halfOf(value.slice(end + 1), scheme, each);
}

/** shadcn's color variables a look may set, with the utility name Tailwind gives each. */
const NAMED = [
  "background foreground card card-foreground popover popover-foreground primary primary-foreground secondary secondary-foreground",
  "muted muted-foreground accent accent-foreground destructive border input ring",
]
  .join(" ")
  .split(" ");
const UTILITY = new Map([...NAMED.map((n) => [`--${n}`, n]), ["--editor-selected", "editor-selection"]]);

/** The colors Tailwind's theme names: shadcn's, the editor's (theme.css) and Tailwind's palette. */
const THEME_COLORS = new Set([
  ...UTILITY.values(),
  ...[...readFileSync(fileURLToPath(new URL("../../../packages/react/src/styles/theme.css", import.meta.url)), "utf8").matchAll(/--color-([a-z0-9-]+):/g)].map(
    (m) => m[1],
  ),
  ...[...readFileSync(createRequire(import.meta.url).resolve("tailwindcss/theme.css"), "utf8").matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]),
]);

const DARK_ROOT = (look) => new RegExp(`^(?:\\.style-${look}:where\\(\\.dark,\\s*\\.dark \\*\\)|:where\\(\\.dark\\)\\s+\\.style-${look})$`);

/** `light-dark(a, b)`'s two halves, or null. */
export function lightDark(value) {
  const m = /^light-dark\((.*)\)$/s.exec(value.trim());
  if (!m) return null;
  let depth = 0;
  for (let i = 0; i < m[1].length; i++) {
    const ch = m[1][i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) return [m[1].slice(0, i), m[1].slice(i + 1)].map((half) => half.replace(/^[\s_]+|[\s_]+$/g, ""));
  }
  return null;
}

/** A look's variables, light and dark, from its sheet's root rules. */
export function sheetVariables(text, look) {
  const light = new Map();
  const dark = new Map();
  postcss.parse(text).walkRules((rule) => {
    const isLight = rule.selector.trim() === `.style-${look}`;
    const isDark = DARK_ROOT(look).test(rule.selector.trim());
    if (!isLight && !isDark) return;
    for (const decl of rule.nodes) {
      if (decl.type !== "decl" || !decl.prop.startsWith("--")) continue;
      const pair = lightDark(decl.value);
      if (isLight) {
        light.set(decl.prop, pair ? pair[0] : decl.value);
        if (!dark.has(decl.prop)) dark.set(decl.prop, pair ? pair[1] : decl.value);
      } else dark.set(decl.prop, decl.value);
    }
  });
  return { light, dark };
}

/**
 * The sheet with each `light-dark()` on its root split: the light value on `.style-<look>`, the dark on
 * `.style-<look>:where(.dark, .dark *)`, as shadcn's `.dark` switches a theme, and each root saying
 * which scheme it paints, so the browser's own controls and any `light-dark()` inside follow it.
 */
export function splitSheet(text, look) {
  const tree = postcss.parse(text);
  tree.walkRules((rule) => {
    if (rule.selector.trim() !== `.style-${look}`) return;
    const darkDecls = [];
    for (const decl of rule.nodes.filter((n) => n.type === "decl")) {
      const pair = decl.prop.startsWith("--") ? lightDark(decl.value) : null;
      if (!pair) continue;
      decl.value = pair[0];
      darkDecls.push(postcss.decl({ prop: decl.prop, value: pair[1] }));
    }
    if (!rule.nodes.some((n) => n.type === "decl" && n.prop === "color-scheme")) rule.prepend(postcss.decl({ prop: "color-scheme", value: "light" }));
    let dark = rule.next();
    while (dark && dark.type !== "rule") dark = dark.next();
    if (!(dark && DARK_ROOT(look).test(dark.selector.trim()))) {
      dark = postcss.rule({ selector: `.style-${look}:where(.dark, .dark *)` });
      dark.append(postcss.decl({ prop: "color-scheme", value: "dark" }));
      rule.after(dark);
    }
    for (const d of darkDecls) {
      const existing = dark.nodes.find((n) => n.type === "decl" && n.prop === d.prop);
      if (existing) existing.value = d.value;
      else dark.append(d);
    }
  });
  return tree.toString();
}

/**
 * Tailwind's own colors, for a color the look has no word for (a highlight's yellow, an insertion's
 * green): its theme's variables, the same in both schemes, each a little behind the look's own.
 */
const TAILWIND = (() => {
  const theme = readFileSync(createRequire(import.meta.url).resolve("tailwindcss/theme.css"), "utf8");
  const out = [];
  for (const m of theme.matchAll(
    /--color-((?:neutral|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+|white|black):\s*([^;]+);/g,
  )) {
    const c = parseColor(m[2]);
    if (c) out.push({ name: `--color-${m[1]}`, utility: m[1], light: c, dark: c, cost: /white|black/.test(m[1]) ? 0.25 : 2 });
  }
  return out;
})();

/** The colors a match may use: each variable the look sets to a color, light and dark, then Tailwind's. */
function palette(vars) {
  const out = [];
  for (const [name, utility] of UTILITY) {
    const light = vars.light.has(name) ? parseColor(vars.light.get(name)) : null;
    const dark = vars.dark.has(name) ? parseColor(vars.dark.get(name)) : null;
    if (light && dark) out.push({ name, utility, light, dark, cost: 0 });
  }
  return [...out, ...TAILWIND];
}

const WHITE = { r: 1, g: 1, b: 1, a: 1 };
const PAGE_DARK = parseColor("oklch(0.145 0 0)");
/** What a look's colors are drawn over, in each scheme: its background, its popover's, or a plain page. */
function grounds(vars) {
  const pick = (scheme, fallback) => {
    for (const name of ["--background", "--popover"]) {
      const c = vars[scheme].has(name) ? parseColor(vars[scheme].get(name)) : null;
      if (c && c.a === 1) return c;
    }
    return fallback;
  };
  return { light: pick("light", WHITE), dark: pick("dark", PAGE_DARK) };
}

const ALPHAS = Array.from({ length: 200 }, (_, i) => (i + 1) / 2);
/** The variable and alpha (in %) nearest `color` in the given schemes, and how far it is. */
function nearest(color, colors, ground, schemes) {
  let best = null;
  for (const v of colors) {
    // a faint tint looks near a gray over the page, but it is a hue: a hue goes to a hue, a gray to a gray
    const family = schemes.some((s) => chroma({ ...color[s], a: 1 }) > 0.012 !== chroma({ ...v[s], a: 1 }) > 0.012) ? 4 : 0;
    for (const alpha of ALPHAS) {
      let worst = family;
      for (const s of schemes) worst = Math.max(worst, deltaE(over(v[s], ground[s], alpha / 100), over(color[s], ground[s])));
      // a round alpha and the variable whole win a near tie: fewer, plainer classes
      const cost = worst + v.cost + (alpha === 100 ? 0 : 0.05) + (alpha % 5 === 0 ? 0 : 0.03);
      if (!best || cost < best.cost) best = { v, alpha, worst, cost };
    }
  }
  return best;
}

/**
 * The variable nearest a shadow's color, whole, at the shadow's own alpha. A shadow falls on whatever
 * is under it, not on the background, so its color is matched as it is and its alpha kept.
 */
function nearestShadow(color, colors, ground, scheme) {
  const whole = { ...color, a: 1 };
  let best = null;
  for (const v of colors) {
    if (v[scheme].a !== 1) continue;
    // the look's own variable wins wider here: a faint shadow's exact shade barely shows
    const cost = deltaE(v[scheme], whole) + v.cost * 4;
    if (!best || cost < best.cost) best = { v, cost };
  }
  const alpha = Math.max(0.5, Math.round(color.a * 200) / 2);
  // how far it is as seen over the background, as the other colors are measured
  const worst = deltaE(over(best.v[scheme], ground[scheme], alpha / 100), over(color, ground[scheme]));
  return { ...best, alpha, worst };
}
const SHADOW_CLASS = /(?:^|:)(?:shadow|drop-shadow|inset-shadow|text-shadow)-\[|\[(?:box-shadow|text-shadow|filter):/;

/** How near a single variable must be, in both schemes, to stand for a color in both. */
const FIT = 2.5;

/** A class's variants (`hover:`, `dark:`) and its utility. */
export function splitClass(c) {
  let cut = 0;
  for (let i = 0, depth = 0; i < c.length; i++) {
    if (c[i] === "[" || c[i] === "(") depth++;
    else if (c[i] === "]" || c[i] === ")") depth--;
    else if (c[i] === ":" && depth === 0) cut = i + 1;
  }
  return { variants: c.slice(0, cut), utility: c.slice(cut) };
}
const withoutDark = (variants) => variants.replace(/(^|:)dark:/, "$1");
const isDark = (variants) => /(^|:)dark:/.test(variants);

/** A color utility of Tailwind's, by the property it sets. */
const COLOR_UTILITIES = [
  "text",
  "bg",
  "border",
  "border-x",
  "border-y",
  "border-t",
  "border-r",
  "border-b",
  "border-l",
  "border-s",
  "border-e",
  "outline",
  "ring",
  "decoration",
  "fill",
  "stroke",
  "caret",
  "accent",
  "divide",
  "from",
  "via",
  "to",
  "shadow",
];
const PROPERTY_UTILITY = {
  color: "text",
  background: "bg",
  "background-color": "bg",
  "border-color": "border",
  fill: "fill",
  stroke: "stroke",
  "outline-color": "outline",
  "text-decoration-color": "decoration",
  "caret-color": "caret",
  "border-top-color": "border-t",
  "border-bottom-color": "border-b",
  "border-left-color": "border-l",
  "border-right-color": "border-r",
  "border-inline-start-color": "border-s",
  "border-inline-end-color": "border-e",
};

// in a class, `_` is a space, so a literal's edges are any character but a letter, a digit or `-`
const LITERAL = /#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])|(?<![a-zA-Z-])(?:rgba?|hsla?|oklch|oklab|lab|lch)\((?!from[\s_])[^()]*\)/g;
const ANY_COLOR = /#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])|(?<![a-zA-Z-])(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\((?!from[\s_])|light-dark\(/;

/** A class's color, read as one value: `{ kind, prefix, value }` for `text-[…]`, `[color:…]` and the like, or a longer value. */
function readUtility(utility) {
  const prop = /^\[([a-z-]+):(.*)\]$/.exec(utility);
  if (prop) return PROPERTY_UTILITY[prop[1]] ? { kind: PROPERTY_UTILITY[prop[1]], value: prop[2] } : { kind: null, property: prop[1], value: prop[2] };
  const m = /^(-?[a-z][a-z-]*?)-\[(?:color:)?(.*)\]$/.exec(utility);
  if (!m) return null;
  return COLOR_UTILITIES.includes(m[1]) ? { kind: m[1], value: m[2] } : { kind: null, prefix: m[1], value: m[2] };
}

/** A value that is a single color: a literal, or `light-dark()` of two. `{ light, dark }` texts, or null. */
function singleColor(value) {
  const v = value.replace(/_/g, " ").trim();
  const pair = lightDark(v);
  if (pair) return parseColor(pair[0]) && parseColor(pair[1]) ? { light: pair[0], dark: pair[1] } : null;
  return parseColor(v) && v !== "transparent" && v !== "white" && v !== "black" ? { light: v, dark: v } : null;
}

const pct = (alpha) => (alpha === 100 ? "" : `/${alpha}`);
const varText = (m) => (m.alpha === 100 ? `var(${m.v.name})` : `--alpha(var(${m.v.name})/${m.alpha}%)`);

/** Rewrites one look's class string; records each match in `log`. */
export function nameColors(classes, ctx, log) {
  const tokens = classes.split(/\s+/).filter(Boolean);
  const parsed = tokens.map((c) => ({ c, ...splitClass(c) }));
  for (const t of parsed) t.read = ANY_COLOR.test(t.utility) ? readUtility(t.utility) : null;
  const out = [];
  const consumed = new Set();
  /** The dark class that sets what `t` sets, for the dark scheme. */
  const darkSibling = (t) =>
    parsed.find(
      (o) =>
        o !== t &&
        o.read &&
        isDark(o.variants) &&
        withoutDark(o.variants) === t.variants &&
        o.read.kind === t.read.kind &&
        (o.read.kind || o.read.property === t.read.property || o.read.prefix === t.read.prefix),
    );
  const own = ctx.colors.filter((v) => v.cost === 0);
  const match = (color, schemes) => nearest(color, ctx.colors, ctx.ground, schemes);
  /**
   * The variables for a color in both schemes: one of the look's that fits both, else one of the
   * look's for each, else one of Tailwind's that fits both, else the nearest for each.
   */
  const resolve = (color) => {
    // the default look's variables are whatever theme the app has: a color the same in both schemes
    // (white on a person's color, a scrim over an image) is Tailwind's, which no theme recolors
    if (ctx.constantsAreTailwind && color.light === color.dark) {
      const any = nearest(
        color,
        ctx.colors.filter((v) => v.cost > 0),
        ctx.ground,
        ["light"],
      );
      return { light: any, dark: any };
    }
    const one = nearest(color, own, ctx.ground, ["light", "dark"]);
    if (one && one.worst <= FIT) return { light: one, dark: one };
    const [l, d] = [nearest(color, own, ctx.ground, ["light"]), nearest(color, own, ctx.ground, ["dark"])];
    if (l && d && l.worst <= FIT && d.worst <= FIT) return { light: l, dark: d };
    const any = match(color, ["light", "dark"]);
    if (any.worst <= FIT) return { light: any, dark: any };
    return { light: match(color, ["light"]), dark: match(color, ["dark"]) };
  };
  for (const t of parsed) {
    if (consumed.has(t)) continue;
    if (!t.read) {
      out.push(t.c);
      continue;
    }
    const dark = isDark(t.variants);
    const sibling = dark ? null : darkSibling(t);
    const single = t.read.kind ? singleColor(t.read.value) : null;
    const siblingSingle = sibling?.read.kind ? singleColor(sibling.read.value) : null;
    if (single && (!sibling || siblingSingle)) {
      // a color utility: one variable for both schemes, or one each
      const light = parseColor(single.light);
      const darkText = dark ? single.light : siblingSingle ? siblingSingle.dark : single.dark;
      const darkColor = darkText === single.light ? light : parseColor(darkText);
      if (sibling) consumed.add(sibling);
      const color = { light, dark: darkColor };
      const clear = (c) => c.a === 0;
      if (clear(light) || clear(darkColor)) {
        // a color that is transparent in one scheme: that scheme says so, the other names its variable
        const l = clear(light) ? null : match(color, ["light"]);
        const d = clear(darkColor) ? null : match(color, ["dark"]);
        if (!dark) out.push(`${t.variants}${t.read.kind}-${l ? `${l.v.utility}${pct(l.alpha)}` : "transparent"}`);
        if (dark || l?.v !== d?.v || l?.alpha !== d?.alpha)
          out.push(`dark:${withoutDark(t.variants)}${t.read.kind}-${d ? `${d.v.utility}${pct(d.alpha)}` : "transparent"}`);
        for (const m of [l, d]) if (m) log.push({ from: t.c, to: m, scheme: m === l ? "light" : "dark" });
        continue;
      }
      if (dark) {
        const m = match(color, ["dark"]);
        log.push({ from: t.c, to: m, scheme: "dark" });
        out.push(`${t.variants}${t.read.kind}-${m.v.utility}${pct(m.alpha)}`);
        continue;
      }
      const { light: l, dark: d } = resolve(color);
      if (l === d) {
        log.push({ from: sibling ? `${t.c} ${sibling.c}` : t.c, to: l, scheme: "both" });
        out.push(`${t.variants}${t.read.kind}-${l.v.utility}${pct(l.alpha)}`);
        continue;
      }
      log.push({ from: sibling ? `${t.c} ${sibling.c}` : t.c, to: l, scheme: "light" }, { from: "", to: d, scheme: "dark" });
      out.push(`${t.variants}${t.read.kind}-${l.v.utility}${pct(l.alpha)}`, `dark:${t.variants}${t.read.kind}-${d.v.utility}${pct(d.alpha)}`);
      continue;
    }
    // a longer value: each color in it, in the schemes the class is drawn in
    const schemes = dark ? ["dark"] : sibling ? ["light"] : ["light", "dark"];
    const resolved = new Map();
    /** A literal in `scheme`: one `light-dark()` gave it, so it is that scheme's alone, or the class's, drawn in each. */
    const named = (lit, scheme, own) => {
      const c = parseColor(lit.replace(/_/g, " "));
      if (!c) return lit;
      if (c.a === 0) return "transparent";
      let m;
      if (SHADOW_CLASS.test(t.c) && c.a < 1) m = nearestShadow(c, ctx.colors, ctx.ground, scheme);
      else if (!own && schemes.length === 2) {
        if (!resolved.has(lit)) resolved.set(lit, resolve({ light: c, dark: c }));
        m = resolved.get(lit)[scheme];
      } else m = match({ light: c, dark: c }, [scheme]);
      log.push({ from: lit, to: m, scheme, within: t.c });
      return varText(m);
    };
    const rewrite = (value, scheme) =>
      halfOf(value, scheme, (half) => half.replace(LITERAL, (lit) => named(lit, scheme, true))).replace(LITERAL, (lit) => named(lit, scheme, false));
    const texts = schemes.map((s) => rewrite(t.c, s));
    if (texts.length === 1 || texts[0] === texts[1]) out.push(texts[0]);
    else out.push(texts[0], `dark:${texts[1]}`);
  }
  return out.map(plain).join(" ");
}

/** A color utility whose value is one variable, as its utility: `text-[var(--foreground)]` is `text-foreground`. */
function plain(c) {
  const { variants, utility } = splitClass(c);
  const m = /^([a-z-]+)-\[(?:color:)?(.*)\]$/.exec(utility);
  if (!m || !COLOR_UTILITIES.includes(m[1])) return c;
  if (/^currentcolor$/i.test(m[2])) return `${variants}${m[1]}-current`;
  const mix = /^color-mix\(in_(?:srgb|oklab),_?currentColor_(\d+(?:\.\d+)?)%,_?transparent\)$/i.exec(m[2]);
  if (mix) return `${variants}${m[1]}-current/${mix[1]}`;
  const v = /^var\(--(?:color-)?([a-z0-9-]+)\)$/.exec(m[2]) ?? /^--alpha\(var\(--(?:color-)?([a-z0-9-]+)\)\/([\d.]+)%\)$/.exec(m[2]);
  const name = v && (v[1] === "editor-selected" ? "editor-selection" : v[1]);
  // only a color Tailwind's theme has makes a utility: `bg-editor-collab-color` would draw nothing
  return name && THEME_COLORS.has(name) ? `${variants}${m[1]}-${name}${v[2] ? `/${v[2]}` : ""}` : c;
}

/** The look's colors and what they are drawn over. */
export function lookContext(look) {
  const vars = look === "default" ? appVariables() : sheetVariables(readFileSync(join(registry, "blocks", BLOCKS[look], `${look}.css`), "utf8"), look);
  return { vars, colors: palette(vars), ground: grounds(vars), constantsAreTailwind: look === "default" };
}

/**
 * The default look's variables: the app's own shadcn theme, which the registry's text reads, as a
 * stock shadcn app sets it on `:root` and `.dark` (the demo's, apps/demo/src/globals.css).
 */
function appVariables() {
  const light = new Map();
  const dark = new Map();
  postcss.parse(readFileSync(join(registry, "../src/globals.css"), "utf8")).walkRules((rule) => {
    const into = rule.selector === ":root" ? light : rule.selector === ".dark" ? dark : null;
    if (into) rule.walkDecls(/^--/, (decl) => into.set(decl.prop, decl.value));
  });
  for (const [name, value] of light) if (!dark.has(name)) dark.set(name, value);
  return { light, dark };
}

/** `next` in `node`'s place, quoted as it was, keeping a template piece's spaces at its ends. */
function written(node, value, next) {
  if (ts.isStringLiteral(node)) return JSON.stringify(next);
  const [, lead, , trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(value);
  const t = `${lead}${next}${trail}`;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return `\`${t}\``;
  if (ts.isTemplateHead(node)) return `\`${t}\${`;
  if (ts.isTemplateMiddle(node)) return `}${t}\${`;
  return `}${t}\``;
}

/** Each class string in a source file, rewritten. */
export function rewriteSource(file, text, ctx, log) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const value = node.text;
      // class strings only: a palette's `light-dark(rgb(…), …)` with spaces is data, not classes
      if (ANY_COLOR.test(value) && value.split(/\s+/).some((c) => /\[[^\]]*$|\]$/.test(c) && ANY_COLOR.test(c))) {
        const next = nameColors(value, ctx, log);
        if (next !== value) edits.push({ start: node.getStart(source), end: node.getEnd(), text: written(node, value, next) });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  let out = text;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const report = args.includes("--report");
  const looks = args.filter((a) => !a.startsWith("--"));
  for (const look of looks.length ? looks : ["default", ...Object.keys(BLOCKS)]) {
    if (look !== "default") {
      const sheetPath = join(registry, "blocks", BLOCKS[look], `${look}.css`);
      const sheet = readFileSync(sheetPath, "utf8");
      const split = splitSheet(sheet, look);
      if (write && split !== sheet) writeFileSync(sheetPath, split);
    }
    const ctx = lookContext(look);
    const log = [];
    const files =
      look === "default"
        ? [join(registry, "editor-text.ts")]
        : [
            join(registry, "styles", `${look}.ts`),
            ...readdirSync(join(registry, "blocks", BLOCKS[look]))
              .filter((f) => /\.tsx?$/.test(f))
              .map((f) => join(registry, "blocks", BLOCKS[look], f)),
          ];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      const next = rewriteSource(file, text, ctx, log);
      if (write && next !== text) writeFileSync(file, next);
    }
    const far = log.filter((l) => l.to.worst > FIT);
    console.log(
      `${look}: ${log.length} colors named, ${far.length} more than ${FIT} from their variable (worst ${Math.max(0, ...log.map((l) => l.to.worst)).toFixed(1)})`,
    );
    if (report)
      for (const l of log.sort((a, b) => b.to.worst - a.to.worst))
        console.log(
          `  ${l.to.worst.toFixed(2).padStart(6)} ${l.scheme.padEnd(5)} ${l.to.v.utility}${pct(l.to.alpha)}  ← ${(l.within ? `${l.from} in ${l.within}` : l.from).slice(0, 150)}`,
        );
  }
}

// A registry style: the registry's parts with a look's classes. A style is a map from a part's hook,
// its `data-slot` or a `cn-*` class on it, to the classes the look gives it
// (`registry/styles/<style>.ts`); applying it merges them into the part's own with tailwind-merge,
// the style's winning, as shadcn's styles do. What comes out is the part's source with other classes,
// which `npm run build:styles` writes as the style's copies of the parts, and the registry publishes.
import ts from "typescript";
import { twMerge } from "tailwind-merge";

/** The string literals and JSX elements of a source, in order. */
function parse(code, file = "part.tsx") {
  return ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.TSX);
}

const attr = (element, name) => element.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name);
const literal = (node) => (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node : undefined);
/** A class string: a literal, or a piece of a template between its `${}`s. */
const piece = (node) => literal(node) ?? (node && (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) ? node : undefined);
/** `text` written as `node` was: quoted, or as its piece of the template, keeping the spaces at its ends. */
function written(node, text) {
  if (ts.isStringLiteral(node)) return JSON.stringify(text);
  const [, lead, , trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(node.text);
  const t = `${lead}${text}${trail}`;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return `\`${t}\``;
  if (ts.isTemplateHead(node)) return `\`${t}\${`;
  if (ts.isTemplateMiddle(node)) return `}${t}\${`;
  return `}${t}\``;
}

/** A `data-slot`'s value, when it is written out. */
export function slotOf(element) {
  const a = attr(element, "data-slot");
  if (!a?.initializer) return undefined;
  if (ts.isStringLiteral(a.initializer)) return a.initializer.text;
  const e = ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined;
  return literal(e)?.text;
}

/** A shadow written out (`shadow-[0_1px_2px_…]`), which tailwind-merge reads as a shadow's color. */
const SHADOW = /^(.*:)?shadow-\[(.*)\]$/;
const SIZED_SHADOW = (variant) => new RegExp(`^${variant.replace(/[[\]().*+?^$|\\/]/g, "\\$&")}shadow-(2xs|xs|sm|md|lg|xl|2xl|none|\\[.*\\])$`);
/** `extra` merged into `classes`, `extra` winning: tailwind-merge's, with a written-out shadow in a sized one's place. */
export function mergeClasses(classes, extra) {
  const shadows = extra
    .split(/\s+/)
    .map((c) => SHADOW.exec(c))
    .filter(Boolean)
    .map((m) => SIZED_SHADOW(m[1] ?? ""));
  const base = classes
    .split(/\s+/)
    .filter((c) => c && !shadows.some((re) => re.test(c)))
    .join(" ");
  // a font size drops the line height before it, in tailwind-merge; a style that sets only the size keeps the part's
  const variant = (c) => /^(?:(?:[^:[(]|\[[^\]]*\]|\([^)]*\))*:)*/.exec(c)[0];
  const leadings = (list) => list.split(/\s+/).filter((c) => /^leading-/.test(c.slice(variant(c).length)));
  const merged = twMerge(base, extra);
  const kept = leadings(base).filter((l) => !leadings(extra).some((e) => variant(e) === variant(l)) && !merged.split(" ").includes(l));
  // and a named size's line height, which the size alone gave, when the style sets the size as a length
  for (const c of base.split(/\s+/)) {
    const size = /^text-(xs|sm|base|lg|xl|[2-9]xl)$/.exec(c.slice(variant(c).length))?.[1];
    const v = variant(c);
    const lengthOnly = extra.split(/\s+/).some((e) => variant(e) === v && /^text-[[(]length:/.test(e.slice(v.length)));
    if (size && lengthOnly && !merged.split(" ").includes(c) && !leadings(`${base} ${extra}`).some((l) => variant(l) === v))
      kept.push(`${v}leading-(--text-${size}--line-height)`);
  }
  return kept.length ? `${merged} ${kept.join(" ")}` : merged;
}
/** Whether a class takes the place of one of `classes`'. */
const overrides = (classes, cls) => mergeClasses(classes, cls).split(" ").length < `${classes} ${cls}`.split(/\s+/).filter(Boolean).length;

/** The edits that give each hooked part the style's classes. */
function edits(code, file, style) {
  const source = parse(code, file);
  const out = [];
  const quote = (s) => JSON.stringify(s);
  // per class string, the style's classes it takes; a string's hooks stay in it
  const adds = new Map();
  const add = (lit, classes) => adds.set(lit, [...(adds.get(lit) ?? []), ...classes]);
  // a data-slot's classes go in after the cn-* hooks', and win over them, as the style's map has it
  const later = [];
  const hooksIn = (text) => text.split(/\s+/).filter((c) => c.startsWith("cn-"));
  const cnCall = (node) => (node && ts.isCallExpression(node) && node.expression.getText(source) === "cn" ? node : undefined);
  /** `classes` into a cn() call's strings: each into the last one it overrides a class of, else the
   * longest, so what the part adds by state still wins and no two strings set one property. */
  const spread = (literals, classes) => {
    const own = (l) => hooksIn(l.text).length === l.text.split(/\s+/).filter(Boolean).length;
    const main = [...literals].filter((l) => !own(l)).sort((a, b) => b.text.length - a.text.length)[0] ?? literals[0];
    for (const c of classes.split(/\s+/).filter(Boolean)) add(literals.filter((l) => overrides(l.text, c)).at(-1) ?? main, [c]);
  };
  const visit = (node) => {
    // a cn-* hook in a class string: the style's classes, merged into its cn() call's strings
    const lit = piece(node);
    // the text's classes (`cn-text-*`, registry/editor-text.ts): a style gives them whole, resolved with the base's
    const text = lit && hooksIn(lit.text).find((c) => c.startsWith("cn-text-") && c in style);
    if (text) {
      const merged = `${style[text]} ${text}`.trim();
      out.push({ start: lit.getStart(source), end: lit.getEnd(), text: ts.isStringLiteral(lit) ? quote(merged) : written(lit, merged) });
    } else if (lit && /(^|\s)cn-[a-z0-9-]+/.test(lit.text)) {
      const hooks = hooksIn(lit.text).filter((c) => style[c]);
      if (hooks.length) {
        const call = cnCall(lit.parent);
        const literals = call ? call.arguments.map(literal).filter(Boolean) : [];
        const classes = hooks.map((h) => style[h]).join(" ");
        if (literals.includes(lit)) spread(literals, classes);
        else add(lit, classes.split(/\s+/));
      }
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const slot = slotOf(node);
      const classes = slot && style[slot];
      if (classes) {
        const a = attr(node, "className");
        const init = a?.initializer;
        if (!a) {
          out.push({ start: node.attributes.getStart(source), end: node.attributes.getStart(source), text: `className=${quote(classes)} ` });
        } else if (init && ts.isStringLiteral(init)) {
          later.push(() => add(init, classes.split(/\s+/)));
        } else if (init && ts.isJsxExpression(init) && init.expression) {
          const e = init.expression;
          const call = cnCall(e);
          const literals = (call?.arguments ?? []).map(literal).filter(Boolean);
          if (literals.length) {
            later.push(() => spread(literals, classes));
          } else if (call) {
            // before what its caller passes (the last argument), or last
            const last = call.arguments[call.arguments.length - 1];
            const own = last && /className/.test(last.getText(source)) && call.arguments.length > 1;
            const at = own ? last.getStart(source) : last ? last.getEnd() : call.arguments.pos;
            out.push({ start: at, end: at, text: own ? `${quote(classes)}, ` : `${last ? ", " : ""}${quote(classes)}` });
          } else {
            out.push({ start: e.getStart(source), end: e.getEnd(), text: `cn(${quote(classes)}, ${e.getText(source)})` });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const run of later) run();
  for (const [lit, classes] of adds) {
    const hooks = hooksIn(lit.text);
    const rest = lit.text
      .split(/\s+/)
      .filter((c) => c && !hooks.includes(c))
      .join(" ");
    const text = `${mergeClasses(rest, classes.join(" "))} ${hooks.join(" ")}`.trim();
    out.push({ start: lit.getStart(source), end: lit.getEnd(), text: ts.isStringLiteral(lit) ? quote(text) : written(lit, text) });
  }
  return out;
}

/** `code` with `style`'s classes. Adds `cn`'s import where a part now needs it. */
export function applyStyle(code, style, file = "part.tsx") {
  if (!style || !Object.keys(style).length) return code;
  const list = edits(code, file, style).sort((a, b) => b.start - a.start);
  if (!list.length) return code;
  let out = code;
  for (const e of list) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  if (/\bcn\(/.test(out) && !/import \{[^}]*\bcn\b[^}]*\} from/.test(out)) out = `import { cn } from "@/lib/utils";\n${out}`;
  return out;
}

/** The hooks a source has: every written `data-slot` and `cn-*` class. */
export function hooksOf(code, file = "part.tsx") {
  const source = parse(code, file);
  const found = new Set();
  const visit = (node) => {
    const lit = piece(node);
    if (lit) for (const c of lit.text.split(/\s+/)) if (c.startsWith("cn-")) found.add(c);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const slot = slotOf(node);
      if (slot) found.add(slot);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

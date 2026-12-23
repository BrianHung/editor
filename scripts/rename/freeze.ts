// The freeze pass (docs/api-freeze.md, "Freeze round 3"): the renames three audits asked for before
// the API freezes, applied to the sources, the registry, the demos, the docs and the site's MDX and
// API tables together, so no name is left behind in one of them. Each rule is a pattern and its
// replacement, scoped to the files it may touch; a few rewrite calls (`facetValue(state, f)` is
// `f.get(state)`), which a pattern can't do across lines, through TypeScript's parser. Paths that
// move (`toc` to `table-of-contents`) move with `git mv`. Running it twice changes nothing the
// second time. Not naming.md, rubric.md and api-freeze.md, which quote the old names on purpose, nor
// changelogs, changesets, API snapshots or `apps/demo/public/r`, which are regenerated.
//
//   node scripts/rename/freeze.ts           rename
//   node scripts/rename/freeze.ts --check   list the files it would change; write nothing
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const check = process.argv.includes("--check");
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

/** The files that read `useComposer()`'s fields by name. */
const COMPOSER_READERS =
  /^(packages\/composer\/(README\.md|test\/react\.test\.tsx)|apps\/demo\/registry\/(message-composer-buttons|comment-composer|blocks\/(claude|slack)-composer\/\w+-composer)\.tsx|apps\/site\/content\/docs\/message-composer\/index\.mdx)$/;

/** A rename: `from` (a regular expression's source, global) becomes `to`, in the files `scope` takes. */
interface Rule {
  from: string;
  /** The replacement, or a function of the match, as `String.prototype.replace` takes. */
  to: string | ((match: string) => string);
  /** Which files: every text file (the default), or only code (TypeScript and JavaScript). */
  scope?: "code" | "all";
  /** Only files whose path matches. */
  only?: RegExp;
}

// An identifier boundary: not after a word character, `$`, `.` or `-` (a CSS name), and not before a word character or `$`.
const word = (name: string) => `(?<![\\w$.-])${name}(?![\\w$])`;
// A member: `.name`, not followed by a word character.
const member = (owner: string, name: string) => `(?<![\\w$])${owner}\\.${name}(?![\\w$])`;

const RULES: Rule[] = [
  // A. Core primitives.
  { from: word("EffectType"), to: "StateEffectType" },
  { from: word("Effect"), to: "StateEffect" },
  { from: word("onEffect"), to: "effectListener" },
  { from: "Command\\.Options(?![\\w$])", to: "Command.Spec" },
  { from: word("isUndoRedo"), to: "isHistoryTransaction", scope: "all" },
  { from: member("mode", "bookkeeping"), to: "mode.markBookkeeping" },
  { from: member("mode", "directEdit"), to: "mode.markDirect" },
  { from: word("setMode"), to: "mode.set", only: /\.(md|mdx)$|^apps\/site\/src\/docs\/api\.ts$|^packages\/react\/test\/mode-prop/ },
  { from: "core\\.setMode\\(", to: "core.mode.set(", scope: "code" },
  { from: "(?<=[\\w$)\\]])\\.keymap(?![\\w$.(:])", to: ".keyBinding" },
  // B. One concept, one word.
  { from: member("codeBlock", "delete"), to: "codeBlock.remove" },
  { from: member("codeBlock", "deleteAt"), to: "codeBlock.removeAt" },
  { from: member("list", "continue"), to: "list.continueItem" },
  { from: member("list", "continueOrLeave"), to: "list.continueOrExit" },
  { from: member("codeBlock", "leaveAfterBlankLines"), to: "codeBlock.exitAfterBlankLines" },
  { from: member("codeBlock", "leaveAfterFence"), to: "codeBlock.exitAfterFence" },
  { from: member("codeBlock", "leaveBelow"), to: "codeBlock.exitBelow" },
  { from: member("codeBlock", "leaveOnTripleEnter"), to: "codeBlock.exitOnTripleEnter" },
  { from: member("codeBlock", "leaveOnClosingFence"), to: "codeBlock.exitOnClosingFence" },
  { from: member("codeBlock", "leaveOnArrowDown"), to: "codeBlock.exitOnArrowDown" },
  { from: word("leaveCode(AfterBlankLines|AfterFence|Below|OnTripleEnter|OnClosingFence|OnArrowDown)"), to: "exitCode$1", scope: "code" },
  { from: member("blockquote", "leave"), to: "blockquote.exit" },
  { from: member("find", "prev"), to: "find.previous" },
  { from: '"findPrev"', to: '"findPrevious"', scope: "code" },
  { from: member("autocompletion\\.keys", "pick"), to: "autocompletion.accept" },
  { from: member("autocompletion\\.keys", "start"), to: "autocompletion.open" },
  { from: "(?<![\\w$])autocompletion\\.keys\\.(?=\\w)", to: "autocompletion." },
  { from: word("EmojiMenuAnchor"), to: "VirtualAnchor" },
  // The menu keeps emoji-components' words (`suggestions`, `pick`, `dismiss`), so its menus draw it: its name says whose shape it is.
  { from: word("UseEmojiMenu"), to: "EmojiSuggestionsValue" },
  { from: member("composer", "canSend"), to: "composer.isSendable" },
  { from: '\\blink\\.mode === "edit"', to: "link.editing" },
  { from: '\\blink\\.mode === "view"', to: "!link.editing" },
  { from: "(?<![\\w$.-])review\\.goTo\\(1\\)", to: "review.next" },
  { from: "(?<![\\w$.-])review\\.goTo\\(-1\\)", to: "review.previous" },
  { from: "\\bcolor\\(\\{([^}]*)\\bblocks\\b", to: "color({$1types" },
  { from: "`color\\(\\{ blocks \\}\\)`", to: "`color({ types })`" },
  { from: '\\benter: "leave"', to: 'enter: "exit"' },
  { from: "(?<=useBubbleMenu\\(\\{ )shouldShow:", to: "show:" },
  { from: "`shouldShow`", to: "`show`", only: /toolbar/ },
  { from: "(?<=codeHighlights\\(\\{ )highlights(?=[,}\\s])(?!:)", to: "highlighter: highlights" },
  { from: "(?<=codeHighlights\\(\\{ )highlights:", to: "highlighter:" },
  { from: "(?<=codeHighlights\\(\\{ )highlighter: highlights:", to: "highlighter:" },
  // Message.Root's Markdown text, beside the `Markdown` serializer its other `markdown`s are.
  { from: "(?<=<Message(?:\\.Root)?\\b(?:[^<>]|=>)*?\\s)markdown=", to: "markdownSource=" },
  { from: "(?<=\\bshow\\(\\{[^}]*)\\bmarkdown(?=[:,} ])", to: "markdownSource", only: /^packages\/message\/test\// },
  // Props spread into a Message: `{...(text ? { markdown: text } : { content })}`.
  { from: "(?<=<Message(?:\\.Root)?\\b[^\\n]*\\{\\.\\.\\.[^\\n]*\\{ )markdown:", to: "markdownSource:" },
  // Package names say the feature's whole word, as `@codemirror/autocomplete` does.
  { from: "@editor-components/toc(?![\\w-])", to: "@editor-components/table-of-contents" },
  { from: "\\bpackages/toc(?![\\w-])", to: "packages/table-of-contents" },
  {
    from: "(?<![\\w$.-])Heading(?=[\\s,;>)\\[\\]|}])",
    to: "HeadingEntry",
    only: /^packages\/table-of-contents\/src\/|^apps\/demo\/registry\/(table-of-contents|page-outline)\.tsx$/,
  },
  // A collapsible list or heading is the feature (its stored node keeps the toggle name), and folding is one feature of its own.
  { from: "(?<=@editor-components/extensions/|\\.\\./src/|\\.\\./)toggle-(list|heading)(?=[\"'])", to: "collapsible-$1", scope: "code" },
  {
    from: "@editor-components/extensions/toggle-(list|heading)\\b",
    to: "@editor-components/extensions/collapsible-$1",
    only: /\.(md|mdx)$|^apps\/site\/src\/docs\/api\.ts$|^scripts\//,
  },
  // The sync helpers in prose, wherever no import says where they come from.
  {
    from: "(?<!\\nimport [^\\n]*)(?<![\\w$.-])(yjsCursors|yjsPositions|yjsUndo|loroCursors|automergeCursors|setCollaborators|collaboratorsOf)(?![\\w$])",
    to: (name: string) => SYNC_MEMBERS.find(([n]) => n === name)?.[2] ?? name,
    only: /\.(md|mdx)$|^apps\/site\/src\/docs\/api\.ts$/,
  },
  // The placeholder's switch, one name in both options: what it does, not the decoration it uses.
  { from: "\\bplaceholderDecoration\\b", to: "markEmptyBlock" },
  { from: "(?<=placeholder\\(\\{[^}]*)\\bdecoration\\b", to: "markEmptyBlock" },
  { from: "(?<=placeholder\\(\\{[^}]*)\\bstrategy\\b", to: "show" },
  { from: "`decoration: false`", to: "`markEmptyBlock: false`", only: /placeholder|extensions\/README|extensions\.test/ },
  { from: "\\bdecoration: false\\b(?= keeps| leaves)", to: "markEmptyBlock: false", only: /extensions\.test/ },
  { from: word("composerConfig"), to: "composer.settings", only: /\.(md|mdx)$|^apps\/site\/src\/docs\/api\.ts$/ },
  // useComposer()'s fields, in the files that read them.
  ...(
    [
      ["isEmpty", "empty"],
      ["isMultiline", "multiline"],
      ["isPending", "sending"],
      ["isEditing", "editing"],
      ["isStreaming", "streaming"],
      ["isFocused", "focused"],
      ["isDisabled", "disabled"],
      ["canSend", "sendable"],
      ["addFiles", "addAttachments"],
    ] as const
  ).map(([from, to]): Rule => ({ from: `(?<![\\w$-])(?<!composer\\.)${from}(?![\\w$])`, to, only: COMPOSER_READERS })),
  { from: "\\bdataset\\.pending\\b", to: "dataset.sending", only: /^packages\/composer\/test\// },
  { from: member("math", "setSource"), to: "math.setLatex" },
  { from: member("composer", "trayFocusRequested"), to: "composer.attachmentsFocusRequested" },
  { from: '"trayFocusRequested"', to: '"attachmentsFocusRequested"', scope: "code" },
  { from: word("CodeBlockViewOptions"), to: "CodeBlockViewsOptions" },
  { from: word("ResolvePage"), to: "PageResolver" },
  { from: word("ResolveLink"), to: "LinkResolver" },
  { from: word("FetchBookmark"), to: "BookmarkFetcher" },
  { from: word("MediaUpload"), to: "MediaUploader" },
  { from: word("PastedColor"), to: "PastedColorResolver" },
  { from: word("ComposerConfig"), to: "ComposerSettings" },
  { from: word("HtmlElementOptions"), to: "HTMLElementOptions" },
  { from: '"blockJSON"', to: '"block-json"' },
  { from: "(?<=\\bsource: )blockJSON(?=\\b)", to: '"block-json"', only: /\.(md|mdx)$/ },
  // C. Our own rules.
  { from: word("ToggleListOptions"), to: "CollapsibleListOptions" },
  { from: word("AutocompleteOptions"), to: "AutocompletionOptions" },
  { from: word("AutocompleteState"), to: "CompletionState" },
  { from: word("autocompleteOf"), to: "autocompletionOf" },
  { from: member("table", "(resize|toggleHeader|previewResize|appendLine|clearLine|duplicateLine|insertLine|moveLine|selectLine)"), to: "table.$1At" },
  { from: member("table", "deleteLine"), to: "table.removeLineAt" },
  // The same, where a file imports the namespace under another name.
  {
    from: member("tables", "(resize|toggleHeader|previewResize|appendLine|clearLine|duplicateLine|insertLine|moveLine|selectLine)"),
    to: "tables.$1At",
    scope: "code",
  },
  { from: member("tables", "deleteLine"), to: "tables.removeLineAt", scope: "code" },
  { from: member("dateParts", "toISO"), to: "toISODate", scope: "code" },
  { from: member("blockActions", "add"), to: "blockActions.insertAt" },
  { from: member("blockIds", "find"), to: "blockIds.blockOf" },
  { from: word("blockTypeOf"), to: "activeBlockTypeOf" },
  { from: word("OpenTableMenu"), to: "TableMenu" },
  { from: word("FilePasteOptions"), to: "FilePasteContext" },
  { from: word("FileDropOptions"), to: "FileDropContext" },
  { from: "(?<![\\w$.-])Say(?=[,;)\\s>]|\\s*=)(?! (what|why|whether|`))", to: "Phrase", scope: "code" },
  { from: word("FindOptions"), to: "FindQuery" },
  { from: word("DateOptions"), to: "DateFormatOptions" },
  { from: member("codeBlock", "target"), to: "codeBlock.targetOf" },
];

// ---------------------------------------------------------------------------------------------
// Files

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
const skipped = (f: string) =>
  /(^|\/)(CHANGELOG\.md|node_modules\/|dist\/|__snapshots__\/|fixtures\/)/.test(f) ||
  f.startsWith(".changeset/") ||
  f.startsWith("scripts/rename/") ||
  f.startsWith("apps/demo/public/r/") ||
  /(^|\/)package-lock\.json$/.test(f) ||
  ["docs/naming.md", "docs/rubric.md", "docs/api-freeze.md"].includes(f);
const isCode = (f: string) => /\.(ts|tsx|mts|mjs|js)$/.test(f) && !f.endsWith(".d.ts");
const files = tracked.filter((f) => !skipped(f) && (isCode(f) || /\.(md|mdx|json|css)$/.test(f)) && existsSync(join(root, f)));

// ---------------------------------------------------------------------------------------------
// Calls: `facetValue(state, facet)` is `facet.get(state)`.

/** `text` with each call of `name(a, b)` rewritten by `rewrite`, innermost first. */
function rewriteCalls(file: string, text: string, name: string, rewrite: (args: string[]) => string): string {
  for (;;) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    let found: ts.CallExpression | undefined;
    const visit = (node: ts.Node) => {
      if (found) return;
      ts.forEachChild(node, visit);
      if (
        !found &&
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === name &&
        node.arguments[1]?.kind !== ts.SyntaxKind.ThisKeyword
      )
        found = node;
    };
    visit(source);
    if (!found) return text;
    const call = found;
    const args = call.arguments.map((a) => a.getText(source));
    text = text.slice(0, call.getStart(source)) + rewrite(args) + text.slice(call.end);
  }
}

const simple = (expression: string) => /^[\w$.]+(\(\))?$/.test(expression);
const getCall = ([state, facet]: string[]) => `${simple(facet ?? "") ? facet : `(${facet})`}.get(${state})`;

// ---------------------------------------------------------------------------------------------
// Imports: a name that moved into a namespace (`Filled` is `Facet.Filled`) is reached through it, and
// an import left unused by a rewrite (`facetValue`) goes.

/** Names that are now members of a namespace a package exports: name → [namespace, package]. */
const INTO_NAMESPACE: Record<string, [string, string]> = {
  Filled: ["Facet", "@editor-components/core"],
  CombinedConfig: ["Facet", "@editor-components/core"],
  ComputeContext: ["Facet", "@editor-components/core"],
  Dependency: ["Facet", "@editor-components/core"],
};
/**
 * Names that are now members of another export: in a file that imports `name` from `from`, the
 * import goes, `ns` is imported in its place, and each use is `to`.
 */
/** Sync helpers that are now members: `[name, namespace, member, the entries that export it]`. */
const SYNC_MEMBERS: [string, string, string, RegExp][] = [
  ["yjsCursors", "yjsSync", "yjsSync.cursors", /collaboration\/yjs$|^\.\.\/src\/yjs$/],
  ["yjsPositions", "yjsSync", "yjsSync.positions", /collaboration\/yjs$|^\.\.\/src\/yjs$/],
  ["yjsUndo", "yjsSync", "yjsSync.undo", /collaboration\/yjs$|^\.\.\/src\/yjs$/],
  ["loroCursors", "loroSync", "loroSync.cursors", /collaboration\/loro$|^\.\.\/src\/loro$/],
  ["automergeCursors", "automergeSync", "automergeSync.cursors", /collaboration\/automerge$|^\.\.\/src\/automerge$/],
  ["setCollaborators", "collaborationCursors", "collaborationCursors.set", /^@editor-components\/collaboration$|^\.\.\/src$/],
  ["collaboratorsOf", "collaborationCursors", "collaborationCursors.collaboratorsOf", /^@editor-components\/collaboration$|^\.\.\/src$/],
];

/** `dateMentions`' date helpers, now the `/dates/format` entry's functions: `[member, function]`. */
const DATE_FORMAT: [string, string][] = [
  ["label", "dateLabel"],
  ["dayAndTime", "dayAndTime"],
  ["formatRange", "formatDateRange"],
  ["formatLong", "formatLongDate"],
  ["fromISO", "fromISODate"],
  ["toISO", "toISODate"],
  ["firstDayOfWeek", "firstDayOfWeek"],
  ["suggestions", "dateSuggestions"],
];

/** Where a file imports the `/dates/format` entry from: its own sources in the package's tests. */
const dateFormatFrom = (f: string) => (f.startsWith("packages/mentions/test/") ? "../src/dates/format" : "@editor-components/mentions/dates/format");

/** `dateMentions.toISO(d)` is `toISODate(d)`, imported from `/dates/format`. */
function moveDateHelpers(f: string, text: string): string {
  const used = DATE_FORMAT.filter(([member]) => new RegExp(`(?<![\\w$.])dateMentions\\.${member}(?![\\w$])`).test(text));
  if (!used.length) return text;
  for (const [member, name] of used) text = text.replace(new RegExp(`(?<![\\w$.])dateMentions\\.${member}(?![\\w$])`, "g"), name);
  if (!isCode(f) || f.startsWith("packages/mentions/src/dates/")) return text;
  const names = used.map(([, name]) => name).sort();
  const line = `import { ${names.join(", ")} } from "${dateFormatFrom(f)}";`;
  const first = text.search(/^import /m);
  return first < 0 ? `${line}\n${text}` : `${text.slice(0, first)}${line}\n${text.slice(first)}`;
}

/** The `/folding` entry beside a `/collapsible-list` one, whichever path names it. */
const foldingFrom = (from: string) => from.replace(/collapsible-list$/, "folding");

const AS_MEMBER: { name: string; from: RegExp; ns: string; to: string; nsFrom?: (from: string) => string }[] = [
  ...(
    [
      ["isFolded", "folding.isFolded"],
      ["toggleFoldAt", "folding.toggleAt"],
      ["toggleFold", "folding.toggle"],
    ] as const
  ).map(([name, to]) => ({ name, from: /collapsible-list$/, ns: "folding", to, nsFrom: foldingFrom })),
  // A sync feature's helpers are its members (R15), as Wordgard's `collab.receive`.
  ...SYNC_MEMBERS.map(([name, ns, to, from]) => ({ name, from, ns, to })),
  { name: "composerConfig", from: /^(@editor-components\/composer|\.\.\/src)$/, ns: "composer", to: "composer.settings" },
  { name: "setMode", from: /^@editor-components\/core$/, ns: "mode", to: "mode.set" },
];

/** Names that moved to another entry: in an import from `from`, they go to `to`. */
const MOVED: { names: string[]; from: string; to: string }[] = [
  {
    names: ["useLatest", "useIsomorphicLayoutEffect", "useMergedRef", "shallowEqual", "defaultAction", "SetRef"],
    from: "@editor-components/react",
    to: "@editor-components/react/utils",
  },
];

/** Each import of a moved name, from its new entry. */
function moveImports(text: string): string {
  for (const { names, from: pkg, to } of MOVED) {
    text = text.replace(importRe, (all, typeOnly: string | undefined, list: string, from: string) => {
      if (from !== pkg) return all;
      const specs = list
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const bare = (s: string) => s.replace(/^type\s+/, "");
      const moved = specs.filter((s) => names.includes(bare(s)));
      if (!moved.length) return all;
      const kept = specs.filter((s) => !names.includes(bare(s)));
      const head = typeOnly ? "import type " : "import ";
      return [kept.length ? `${head}{ ${kept.join(", ")} } from "${from}";` : "", `${head}{ ${moved.join(", ")} } from "${to}";`].filter(Boolean).join("\n");
    });
  }
  return text;
}

/** Names a rewrite can leave unused, dropped from an import then. */
const DROPPED_WHEN_UNUSED = ["facetValue", "setMode", "dateMentions"];

const importRe = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+"([^"]+)";?/g;

function fixImports(text: string): string {
  // Names moved into a namespace: `Filled<T>` is `Facet.Filled<T>`, imported through `Facet`.
  for (const [name, [ns, pkg]] of Object.entries(INTO_NAMESPACE)) {
    const imported = [...text.matchAll(importRe)].some((m) => m[3] === pkg && m[2]?.split(",").some((s) => s.replace(/^\s*type\s+/, "").trim() === name));
    if (!imported) continue;
    text = text.replace(importRe, (all, typeOnly: string | undefined, names: string, from: string) => {
      if (from !== pkg) return all;
      const kept = names.split(",").filter((s) => s.replace(/^\s*type\s+/, "").trim() !== name);
      const hasNs = kept.some((s) => s.replace(/^\s*type\s+/, "").trim() === ns);
      if (!hasNs) kept.push(typeOnly ? ` ${ns}` : ` type ${ns}`);
      return `import ${typeOnly ?? ""}{${kept.filter((s) => s.trim()).join(",")} } from "${from}";`;
    });
    text = text.replace(new RegExp(`(?<![\\w$.])${name}(?=[<\\s,;)\\]|&])`, "g"), (m, offset: number) => {
      // Not inside an import statement.
      const line = text.slice(text.lastIndexOf("\n", offset) + 1, offset);
      return /^\s*import\b/.test(line) || (/^\s*(type\s+)?\w*\s*$/.test(line) && false) ? m : `${ns}.${name}`;
    });
  }
  for (const { name, from: pkg, ns, to, nsFrom } of AS_MEMBER) {
    let found = false;
    text = text.replace(importRe, (all, typeOnly: string | undefined, names: string, from: string) => {
      if (!pkg.test(from) || typeOnly) return all;
      const list = names
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!list.includes(name)) return all;
      found = true;
      const kept = list.filter((s) => s !== name);
      if (!nsFrom && !kept.includes(ns)) kept.push(ns);
      const own = kept.length ? `import { ${kept.join(", ")} } from "${from}";` : "";
      if (!nsFrom) return own;
      // One import of the namespace, however many of its names moved.
      const target = nsFrom(from);
      const imported = [...text.matchAll(importRe)].some((m) => m[3] === target && m[2]?.split(",").some((s) => s.trim() === ns));
      return imported ? own : `${own}${own ? "\n" : ""}import { ${ns} } from "${target}";`;
    });
    if (found) text = text.replace(new RegExp(`(?<![\\w$.])${name}(?![\\w$:])`, "g"), to);
  }
  for (const name of DROPPED_WHEN_UNUSED) {
    const uses = text.match(new RegExp(`(?<![\\w$.])${name}(?![\\w$])`, "g"))?.length ?? 0;
    if (uses !== 1) continue;
    text = text.replace(importRe, (all, typeOnly: string | undefined, names: string, from: string) => {
      const kept = names.split(",").filter((s) => s.trim() !== name);
      if (kept.length === names.split(",").length) return all;
      return kept.some((s) => s.trim()) ? `import ${typeOnly ?? ""}{${kept.join(",")}} from "${from}";` : "";
    });
  }
  return text;
}

// ---------------------------------------------------------------------------------------------

let changed = 0;
for (const f of files) {
  const path = join(root, f);
  const before = readFileSync(path, "utf8");
  let text = before;
  for (const rule of RULES) {
    if (rule.scope === "code" && !isCode(f)) continue;
    if (rule.only && !rule.only.test(f)) continue;
    text = text.replace(new RegExp(rule.from, "g"), rule.to as string);
  }
  if (isCode(f) && /\.(ts|tsx|mts)$/.test(f) && text.includes("facetValue(")) {
    text = rewriteCalls(f, text, "facetValue", getCall);
  }
  text = moveDateHelpers(f, text);
  if (/\.(ts|tsx|mts|md|mdx)$/.test(f)) text = moveImports(fixImports(text));
  if (!isCode(f)) text = text.replace(/facetValue\(([\w$.]+), ([\w$.]+)\)/g, "$2.get($1)");
  if (text === before) continue;
  changed++;
  if (check) console.log(f);
  else writeFileSync(path, text);
}
console.log(`${check ? "Would change" : "Changed"} ${changed} files.`);

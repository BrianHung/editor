// @vitest-environment node
// The repository's checks fail on what they are for: a check that can't fail guards nothing.
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, test } from "vitest";
import { isEditorToken } from "../packages/react/src/styles/tokens";
import {
  attrsReads,
  booleanBundles,
  borrowedHelpers,
  camelCaseValues,
  citedProducts,
  entryProblems,
  facetNameProblems,
  firstWins,
  misreadFallbacks,
  mutatingFilters,
  productNames,
  silentCatches,
  transactionFacets,
  undeclaredTokens,
  usedTokens,
} from "../scripts/rules";

test("an options interface over the boolean budget fails", () => {
  // an options interface over the boolean budget fails, however its booleans are written
  const snapshot = `
interface FeedOptions {
    a?: boolean;
    b?: boolean | undefined;
    readonly c: boolean;
    d?: true | false | undefined;
    label?: string | undefined;
    nested?: { e: boolean; f: boolean } | undefined;
}
interface ShortOptions {
    a?: boolean | undefined;
    b?: boolean | undefined;
    c?: boolean | undefined;
}
interface NotAnOptionsBag {
    a: boolean; b: boolean; c: boolean; d: boolean;
}`;
  expect(booleanBundles(snapshot, 3)).toEqual([{ name: "FeedOptions", line: 2, booleans: 4 }]);
});

test("a camelCase string value fails", () => {
  const snapshot = `
interface MarksOptions {
    show?: "always" | "atCaret" | undefined;
    order?: "day-month-year" | "monthDayYear";
}
interface Props extends Omit<Base, "onSelect" | "autoFocus"> {}
type Picked = Pick<Media, "aspectRatio" | "align">;
type NodeProps = Props["nodeProps"];`;
  expect(camelCaseValues(snapshot).map(({ line, value }) => [line, value])).toEqual([
    [3, "atCaret"],
    [4, "monthDayYear"],
  ]);
});

test("a product name in an entry's API fails", () => {
  // a product's name in any entry's API fails, as a name or a value: entries are named for formats
  const snapshot = `// ./clipboard
interface PasteSources {
    notion: { block: NotionBlock };
}
type Preset = "default" | "slack";
declare function clipboard(): void;

// ./clipboard/notion
interface NotionBlock { id: string }
declare const blockJSON: Reader<"block-json">;`;
  expect(productNames(snapshot).map(({ entry, line, name }) => [entry, line, name])).toEqual([
    ["./clipboard", 3, "notion"],
    ["./clipboard", 3, "NotionBlock"],
    ["./clipboard", 5, "slack"],
    ["./clipboard/notion", 9, "NotionBlock"],
  ]);
});

test("an attribute read by name fails", () => {
  const source = `
const a = node.attrs.level;
const b = node.attrs["level"];
const { level, id } = node.attrs;
const typed = headingAttrsOf(node).level;
const probed = node.attrs[name];
const copied = { ...node.attrs, level: 2 };`;
  expect(attrsReads("fixture.ts", source).map((found) => found.line)).toEqual([2, 3, 4]);
});

test("an undeclared token fails", () => {
  const css = ".style-x { --editor-menu-acent: red; color: var(--editor-font, var(--editor-block-gap)); }";
  expect(undeclaredTokens(css, isEditorToken)).toEqual(["--editor-menu-acent"]);
  expect(undeclaredTokens('const style = { "--editor-toolbar-disabled": "1" }; // --editor-foo-bar', isEditorToken, { comments: true })).toEqual([
    "--editor-foo-bar",
    "--editor-toolbar-disabled",
  ]);
});

test("a read falls back only as the manifest declares", () => {
  // a read falls back only as the manifest declares, through any token whose fallbacks reach it
  const declared = new Map([
    ["--editor-block-gap", { value: "1rem" }],
    ["--editor-message-block-gap", { fallback: "--editor-block-gap" }],
    ["--editor-list-run-gap", { fallback: "--editor-block-gap" }],
    ["--editor-placeholder", {}],
  ]);
  const css = `a { margin: var(--editor-list-run-gap, var(--editor-message-block-gap, var(--editor-block-gap))); }
    b { margin: var(--editor-list-run-gap, var(--editor-placeholder)); padding: var(--editor-block-gap, var(--editor-list-run-gap)); }
    c { color: var(--editor-placeholder, var(--editor-muted)); /* var(--editor-placeholder, var(--editor-x)) */ }`;
  expect(misreadFallbacks(css, declared)).toEqual([
    "--editor-block-gap falls back to --editor-list-run-gap, but has a default, so never falls back",
    "--editor-list-run-gap falls back to --editor-placeholder, not --editor-block-gap as the manifest declares",
    "--editor-placeholder falls back to --editor-muted, which the manifest doesn't declare",
  ]);
});

test("a token is used where a part names it", () => {
  const source = [
    "const ring = `var(--editor-swatch-ring-$",
    "{tint})`;",
    'const theme = { prefix: "--editor-code-" }; /* --editor-gone */ x("--editor-menu-muted")',
  ];
  const { names, families } = usedTokens(source.join(""));
  expect([...names]).toEqual(["--editor-menu-muted"]);
  expect(families).toEqual(["--editor-swatch-ring-", "--editor-code-"]);
});

test("a facet named for what it collects fails", () => {
  const source = `
export const keymap = Facet.define<readonly KeyBinding[]>({ name: "keymap" });
export const nodeSpecs = Facet.define<Record<string, NodeSpec>>({ name: "nodeSpecs" });
export const keepsBlockMarks = Facet.define<boolean, boolean>({ name: "keepsBlockMarks" });
const blockWidthFacet = Facet.define<WidthInput>({ name: "blockWidth" });
export const readers = Facet.define<Reader>({ name: "readers" });
const config = Facet.define<Options>({ name: "autocompleteConfig" });`;
  expect(facetNameProblems("facets.ts", source).map(({ line }) => line)).toEqual([6, 7]);
});

// Core's facets given a transaction, as the rules read them: one that rewrites it, one that
// corrects it, and one that judges it.
const coreFacets = transactionFacets([
  {
    file: "packages/core/src/extension.ts",
    text: `
export const dispatchFilter = Facet.define<(tr: Transaction, state: EditorState) => Transaction | null>({ name: "dispatchFilter" });
export const correction = Facet.define<(tr: Transaction, state: EditorState) => void>({ name: "correction" });
export const remoteTransaction = Facet.define<(tr: Transaction) => boolean>({ name: "remoteTransaction" });`,
  },
]);
const filters = (text: string) => mutatingFilters("packages/x/src/index.ts", text, coreFacets);
const catches = (text: string) => silentCatches("packages/x/src/index.ts", text);
const combines = (text: string) => firstWins("packages/x/src/index.ts", text);
const cited = (text: string) => citedProducts("packages/x/src/index.ts", text);

// Audit 8's violations, each written the way the check it names missed (or caught) it.
const audit8: Record<string, () => readonly unknown[]> = {
  "v1 a filter that changes its transaction": () => filters(`export const v1 = new Plugin({ filterTransaction(tr) { tr.setMeta("x", 1); return true; } });`),
  "v2 the same, through a helper": () =>
    filters(`const mark = (t: any) => t.setMeta("x", 1);
export const v2 = new Plugin({ filterTransaction(tr) { mark(tr); return true; } });`),
  "v3 the same, as an expression": () => filters(`export const v3 = new Plugin({ filterTransaction: (tr) => !!tr.setMeta("x", 1) });`),
  "v4 a facet input that rewrites": () => filters(`export const v4 = dispatchFilter.of((tr) => tr.insertText("!"));`),
  "v5 a combine that keeps xs[0]": () => combines(`export const v5 = Facet.define<string, string>({ name: "v5", combine: (xs) => xs[0] ?? "" });`),
  "v6 one that destructures [first]": () => combines(`export const v6 = Facet.define<string, string>({ name: "v6", combine: ([first]) => first ?? "" });`),
  "v7 one that keeps xs.at(0)": () => combines(`export const v7 = Facet.define<string, string>({ name: "v7", combine: (xs) => xs.at(0) ?? "" });`),
  "v8 an editor cited": () => cited(`/** As CodeMirror's history. */\nexport const v8 = 1;`),
  "v9 apps cited in any case and possessive": () =>
    cited(`/** Works like Google's editor and like ProseMirror-based Tiptap's. Also like Microsoft Word. */\nexport const v9 = 1;`),
  "v10 a catch that drops its error": () => catches(`export function v10() { try { JSON.parse("x"); } catch {\n  return null; } }`),
  "v11 the same, with a binding": () => catches(`export function v11() { try { JSON.parse("x"); } catch (_e) {\n  return null; } }`),
  // Not assignable: `plugin` is a `Facet<Plugin | readonly Plugin[]>`, so a function of the context is no input of it.
  "v12 a facet of plugins given a function": () => pluginOfErrors(`plugin.of((ctx: unknown) => new Plugin({}));`).filter((code) => code === 2345),
  "a helper-only entry": () =>
    entryProblems({ name: "@editor-components/extensions", exports: { "./zz-helper": "./src/zz-helper.ts" } }, "// ./zz-helper\nexport { type Helper };\n"),
};

/** The type errors a line in a package's source (beside core's `plugin` and `Plugin`) has, by code: the type is the check. */
function pluginOfErrors(line: string): readonly number[] {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const file = `${root}packages/extensions/src/__fixture__.ts`;
  const text = `import { plugin } from "@editor-components/core";\nimport { Plugin } from "prosemirror-state";\n${line}\n`;
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(`${root}tsconfig.base.json`, ts.sys.readFile).config, ts.sys, root);
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile;
  host.getSourceFile = (name, version, ...rest) => (name === file ? ts.createSourceFile(name, text, version) : read(name, version, ...rest));
  const program = ts.createProgram([file], options, host);
  return program.getSemanticDiagnostics(program.getSourceFile(file)).map((d) => d.code);
}

test("each of audit 8's violations fails its check", () => {
  const missed = Object.entries(audit8)
    .filter(([, check]) => check().length === 0)
    .map(([name]) => name);
  expect(missed).toEqual([]);
  expect(pluginOfErrors("plugin.of(new Plugin({}));")).toEqual([]);
}, 30_000);

test("a judge that changes its transaction fails, however written", () => {
  const source = `
import { isPick, pick } from "./state";
const undone = new WeakSet<Transaction>();
const reads = (tr: Transaction, state: EditorState) => isRemoteTransaction(tr, state) || tr.getMeta("x") === 1;
export function bindingTransactions(applied: (tr: Transaction) => boolean) {
  return new Plugin({ filterTransaction(tr, state) { if (applied(tr) && reads(tr, state)) undone.add(tr); return !tr.docChanged; } });
}
const answers = new Plugin({ filterTransaction: (tr, state) => reads(tr, state) && countText(tr.doc) < 10 });
const fixes = correction.of((tr) => { tr.setMeta("fixed", true); });
const asks = remoteTransaction.of((tr) => undone.has(tr));
const picks = remoteTransaction.of(isPick);
const alias = new Plugin({ filterTransaction(tr) { const t = tr; t.steps.length; return t.scrollIntoView() !== null; } });
const assigns = new Plugin({ filterTransaction(tr) { tr.time = 0; return true; } });
const unknown = new Plugin({ filterTransaction: (tr) => record(tr) });
const marks = remoteTransaction.of((tr) => !!pick(tr));`;
  const state = `export const isPick = (tr: Transaction) => effectValues(tr, picked).length > 0;\nexport const pick = (tr: Transaction) => tr.setMeta("pick", true);`;
  const load = (file: string) => (file === "packages/x/src/state.ts" ? state : undefined);
  expect(mutatingFilters("packages/x/src/index.ts", source, coreFacets, load).map(({ line }) => line)).toEqual([12, 13, 14, 15]);
});

test("a combine keeping one input fails unless it says which wins", () => {
  const source = `
const a = Facet.define<string, string>({ combine(xs) { const [first = ""] = xs; return first; } });
const b = Facet.define<string, string>({ combine: (inputs) => inputs[inputs.length - 1] });
const c = Facet.define<string, string>({ combine: (xs) => xs.find(() => true) ?? "" });
// The highest input wins: one locale for the editor.
const d = Facet.define<string, string>({ combine: (xs) => xs[0] ?? "" });
/** The mode; the first by priority wins. */
const e = Facet.define<string, string>({ combine: (modes) => modes[0] ?? "edit" });
const f = Facet.define<string[], string[]>({ combine: (lists) => lists.flat() });
const g = Facet.define<true, boolean>({ combine: (xs) => xs.length > 0 });
const h = Facet.define<Options, Config>({ combine: (inputs) => Facet.combineConfig(inputs, {}) });`;
  expect(combines(source).map(({ line }) => line)).toEqual([2, 3, 4]);
});

test("a doc comment citing another editor fails, in any case", () => {
  const source = `
/** Reads codemirror's history, and Notion's. */
// CodeMirror's, in a line comment, is the code's own business.
/** Built on ProseMirror; a notion of a linear scan; Word's lists; GitHub's task lists. */
const s = "/** Tiptap */";
const t = <p>// Tiptap</p>;`;
  expect(citedProducts("x.tsx", source).map(({ line, name }) => [line, name])).toEqual([
    [2, "codemirror"],
    [2, "Notion"],
  ]);
});

test("a catch that drops its error without a reason fails", () => {
  const source = `
try { a(); } catch {}
try { a(); } catch (error) { return null; }
load().catch(() => {});
try { a(); } catch {
  // A missing file is the empty list.
  return [];
}
try { a(); } catch (error) { report(error); }
try { a(); } catch { throw new Error("no"); }
load().catch((error) => console.error(error));
load().catch(() => null); // never: the comment is outside
try { view.posAtDOM(node, 0); } catch (error) { report(error); }`;
  expect(catches(source).map(({ line }) => line)).toEqual([2, 3, 4, 12, 13]);
});

test("a type in an API that says how it was built fails", () => {
  const snapshot = `
declare function optionId(id: string, list: Pick<CompletionState, "path">, index: number): string;
type BookmarkMetadata = Partial<Pick<BookmarkAttrs, "title">>;
declare function compute(ctx: Facet.ComputeContext): Plugin;
declare function make(spec: Facet.Spec<string>): Command.Named;
interface ListProps extends Omit<useRender.ComponentProps<"div">, "id"> {}
declare const List: react.ForwardRefExoticComponent<Omit<ListProps, "ref"> & react.RefAttributes<HTMLDivElement>>;
declare const Picker: Omit<typeof Root, "Root">;
type RootProps = Omit<NodeViewComponentProps, "nodeProps">;`;
  expect(borrowedHelpers(snapshot).map(({ line, name }) => [line, name])).toEqual([
    [2, 'Pick<CompletionState, "path">'],
    [3, 'Partial<Pick<BookmarkAttrs, "title">>'],
    [4, "Facet.ComputeContext"],
  ]);
});

test("a check that runs fewer units than it planned fails", async () => {
  // a planned unit that never ran fails the check, naming it, and a task that isn't a promise is refused
  const { plan, settled } = await import("../scripts/plan");
  const planned = plan("install", ["vite-npm", "next-npm"]);
  planned.done("vite-npm");
  expect(() => planned.finish()).toThrow("1 of 2 planned never ran: next-npm");
  await expect(settled(["a page's source, not a task"])).rejects.toThrow(TypeError);
});

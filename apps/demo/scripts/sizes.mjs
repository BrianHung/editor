// What each of the registry's main items adds to an app, gzipped: the JavaScript a page that renders
// it loads before it shows, past a React app's own, as a Vite build splits it (what loads later, as
// KaTeX and Mermaid do, is not counted). Each has a budget it must stay under, and the docs state
// the sizes from apps/site/src/docs/sizes.json, which this writes.
//
//   node apps/demo/scripts/sizes.mjs           check each item against its budget and the docs' sizes
//   node apps/demo/scripts/sizes.mjs --write   write the sizes the docs state
//   node apps/demo/scripts/sizes.mjs --why editor   also list what one item's size is made of
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import react from "@vitejs/plugin-react";
import { build, defaultClientConditions } from "vite";
import config, { components } from "../vite.config.ts";

const demo = fileURLToPath(new URL("..", import.meta.url));
const sizesFile = join(demo, "../site/src/docs/sizes.json");
const work = join(demo, "node_modules/.cache/sizes");

/** Each item as its docs page renders it, with its budget in KB. */
const ITEMS = {
  editor: {
    budget: 340,
    code: `import { Editor } from "@/components/editor";
root.render(<Editor aria-label="Text" />);`,
  },
  "message-composer": {
    budget: 370,
    code: `import { composer } from "@editor-components/composer";
import { Editor } from "@editor-components/react";
import { message, MessageComposer } from "@/components/message-composer";
import { MentionMenu } from "@/components/ui/mention-menu";
import { people } from "@/components/sample-data";
const extension = [composer(), message()];
root.render(
  <Editor.Root extensions={extension}>
    <MessageComposer placeholder="Message" onSend={() => {}}>
      <MessageComposer.Content />
      <MessageComposer.Footer><MessageComposer.End><MessageComposer.Send /></MessageComposer.End></MessageComposer.Footer>
      <MentionMenu sections={[{ items: people }]} />
    </MessageComposer>
  </Editor.Root>,
);`,
  },
  "page-editor": {
    budget: 600,
    code: `import { PageEditor } from "@/components/page-editor";
root.render(<PageEditor />);`,
  },
};

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const input = { react: join(work, "react.tsx") };
const head = `import { createRoot } from "react-dom/client";\nconst root = createRoot(document.body);\n`;
writeFileSync(input.react, `${head}root.render(<p />);\n`);
for (const [name, item] of Object.entries(ITEMS)) {
  input[name] = join(work, `${name}.tsx`);
  writeFileSync(input[name], `${head}${item.code}\n`);
}

const built = await build({
  configFile: false,
  root: demo,
  logLevel: "error",
  plugins: [components, react()],
  resolve: { ...config.resolve, conditions: ["@editor-components/source", ...defaultClientConditions] },
  build: { write: false, outDir: work, rollupOptions: { input } },
});
const [output] = Array.isArray(built) ? built : [built];
const chunks = new Map(output.output.filter((file) => file.type === "chunk").map((chunk) => [chunk.fileName, chunk]));

/** The chunks an entry loads before it runs: it and what it imports, not what it imports later. */
function loaded(name) {
  const entry = [...chunks.values()].find((chunk) => chunk.isEntry && chunk.name === name);
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const next of chunks.get(file)?.imports ?? []) visit(next);
  };
  visit(entry.fileName);
  return seen;
}

const app = loaded("react");
const kb = (bytes) => Math.round(bytes / 1024);
const sizes = Object.fromEntries(
  Object.keys(ITEMS).map((name) => {
    const own = [...loaded(name)].filter((file) => !app.has(file));
    return [name, kb(own.reduce((sum, file) => sum + gzipSync(chunks.get(file).code).length, 0))];
  }),
);
// What an item's size is made of, by package or registry file, before minifying.
const why = process.argv.includes("--why") ? process.argv[process.argv.indexOf("--why") + 1] : null;
if (why) {
  const by = new Map();
  for (const file of loaded(why))
    if (!app.has(file))
      for (const [id, module] of Object.entries(chunks.get(file).modules)) {
        const from = /node_modules\/(@base-ui\/react\/[^/]+|(?:@[^/]+\/)?[^/]+)/.exec(id)?.[1] ?? /(?:registry|packages\/[^/]+)\/.*$/.exec(id)?.[0] ?? id;
        by.set(from, (by.get(from) ?? 0) + module.renderedLength);
      }
  for (const [from, bytes] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`  ${kb(bytes)} KB  ${from}`);
}
rmSync(work, { recursive: true, force: true });

// The docs say "about" a size, to the nearest 10 KB, so a small change leaves them standing.
const stated = Object.fromEntries(Object.entries(sizes).map(([name, size]) => [name, Math.round(size / 10) * 10]));
let failed = false;
for (const [name, size] of Object.entries(sizes)) {
  const { budget } = ITEMS[name];
  console.log(`${name}: ${size} KB gzipped past React's own (budget ${budget} KB)`);
  if (size > budget) {
    failed = true;
    console.error(`  over its budget: load what it needs later (a dynamic import), or raise the budget in apps/demo/scripts/sizes.mjs with the reason`);
  }
}
if (process.argv.includes("--write")) writeFileSync(sizesFile, `${JSON.stringify(stated, null, 2)}\n`);
else if (readFileSync(sizesFile, "utf8") !== `${JSON.stringify(stated, null, 2)}\n`) {
  failed = true;
  console.error(`The docs' sizes are out of date: node apps/demo/scripts/sizes.mjs --write`);
}
if (failed) process.exit(1);

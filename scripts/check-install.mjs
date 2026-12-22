// Installs the documented quickstarts into a fresh Vite app from the packages' tarballs, as npm would
// publish them, then type-checks and builds it; fails on any error. Run after `npm run build:packages`.
// - Headless: the Installation page's "Headless parts" sample, with the packages it names.
// - Third party: scripts/third-party, each extension point a package of its own uses (a media block
//   in `MediaBlockAttrs`, a framework in `ComponentTypes`, a completion source, an embed provider, a
//   paste source), type-checked against the published types, then run once in jsdom.
// - Components: the page editor as its Manual tab adds it: every registry item it needs, copied where
//   shadcn puts them, the packages the registry pins, and the Installation page's CSS and page.
// - Registry: with npm, pnpm and Bun, each that is installed, the shadcn CLI adds from the registry
//   served on localhost as the `@editor` namespace the page editor, then the message composer, then
//   the Code Block page's packages, one after another as an app would, then every other item. Then
//   the app is installed afresh from its package.json alone, without the lockfile. Any install that
//   fails to resolve fails the check, as does prosemirror-view or react-prosemirror saved at another
//   version than the registry's, a second prosemirror-view installed, or the built CSS putting
//   Tailwind's utilities under the editor's.
// - Recipes: each app recreation (`notion-page`, `slack-composer`, …) added alone to a fresh app with
//   npm, as its docs page says, then a page that renders it type-checked and built.
// The @editor-components packages come from the tarballs (npm `overrides`); everything else from npm.
// `--keep` leaves the apps in place and prints where; `--only <app>` checks one of them; `--quick`,
// the landing gate's, checks the Components app alone: npm, the page editor's items, type-checked.
// Package managers cache where scripts/caches.mjs says.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { promisify } from "node:util";
import { publicPackages, publishedManifest, root } from "./manifest.mjs";
import { cacheEnv } from "./caches.mjs";

Object.assign(process.env, cacheEnv());

const keep = process.argv.includes("--keep");
const quick = process.argv.includes("--quick");
const only = quick ? "components" : process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
const site = join(root, "apps/site");
const registry = join(root, "apps/demo/public/r");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

/** The ```lang block after `heading` on an MDX page whose fence line contains `title`. */
function sample(page, heading, title) {
  const text = readFileSync(join(site, "content/docs", page, "index.mdx"), "utf8");
  const from = text.indexOf(heading);
  if (from < 0) throw new Error(`${page}: no "${heading}"`);
  const m = new RegExp(`^\`\`\`\\w+ title="${title}"\\n([\\s\\S]*?)^\`\`\`$`, "m").exec(text.slice(from));
  if (!m) throw new Error(`${page}: no ${title} sample after "${heading}"`);
  return m[1];
}

/** The `install="…"` arguments of the first PackageManagers after `heading`. */
function installArgs(page, heading) {
  const text = readFileSync(join(site, "content/docs", page, "index.mdx"), "utf8");
  const m = /<PackageManagers install="([^"]+)" \/>/.exec(text.slice(text.indexOf(heading)));
  if (!m) throw new Error(`${page}: no install after "${heading}"`);
  return m[1].split(/\s+/).filter((arg) => arg !== "-E");
}

/** The `shadcn add` arguments of the first PackageManagers on `page` that runs it. */
function dlxArgs(page) {
  const text = readFileSync(join(site, "content/docs", page, "index.mdx"), "utf8");
  const m = /<PackageManagers dlx="shadcn@latest (add [^"]+)" \/>/.exec(text);
  if (!m) throw new Error(`${page}: no shadcn add`);
  return m[1];
}

/** Runs `cmd`, echoing it; fails if it fails, or if npm couldn't resolve the tree (the CLI may carry on). */
async function cli(cmd, args, cwd) {
  const { stdout, stderr } = await promisify(execFile)(cmd, args, { cwd, maxBuffer: 1 << 26 }).catch((error) => {
    console.error(error.stdout, error.stderr);
    throw error;
  });
  process.stdout.write(stdout + stderr);
  if (/ERESOLVE|Could not resolve dependency|Failed to install/i.test(stdout + stderr))
    throw new Error(`${cmd} ${args.join(" ")}: the dependencies didn't resolve`);
}

/** The package managers the registry is installed with, each if it is on this machine. */
const PACKAGE_MANAGERS = ["npm", "pnpm", "bun"];
const LOCKFILES = ["package-lock.json", "pnpm-lock.yaml", "bun.lock", "bun.lockb"];

const installed = (pm) => {
  try {
    execFileSync(pm, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

/** Each recipe, and a page that renders its component as its docs page does. */
const page = (block, component, props = "") =>
  `import { ${component} } from "@/components/${block}";\n\nexport default function Page() {\n  return <${component}${props} />;\n}\n`;
const onSend = " onSend={(message) => console.log(message.text)}";
const RECIPES = {
  "notion-page": page("notion-page", "NotionPage"),
  "linear-issue": page("linear-issue", "LinearIssue"),
  "slack-composer": page("slack-composer", "SlackComposer", onSend),
  "chatgpt-composer": page("chatgpt-composer", "ChatGPTComposer", onSend),
  "claude-composer": page("claude-composer", "ClaudeComposer", onSend),
};

/** The versions of `name` installed anywhere under `modules`, nested and in pnpm's store included. */
function copiesOf(modules, name) {
  const versions = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const path = join(dir, entry.name);
      if (entry.name === name && existsSync(join(path, "package.json"))) versions.add(json(join(path, "package.json")).version);
      else walk(path);
    }
  };
  walk(modules);
  return versions;
}

/** Fails unless the built CSS puts the editor's layers between Tailwind's base and its utilities, so a class wins over the editor. */
function layered(dir) {
  const assets = join(dir, "dist/assets");
  const css = readdirSync(assets)
    .filter((file) => file.endsWith(".css"))
    .map((file) => readFileSync(join(assets, file), "utf8"))
    .join("\n");
  // Layers stack in the order they are first named, in a statement or a block.
  const order = [...new Set([...css.matchAll(/@layer\s+([^;{]+)[;{]/g)].flatMap((m) => m[1].split(",").map((name) => name.trim().split(".")[0])))];
  const at = (layer) => order.indexOf(layer);
  if (!(at("base") < at("editor-components") && at("editor-components") < at("utilities")))
    throw new Error(`${dir}: the CSS's layers are ${order.join(", ")}; the editor's must be after base and before utilities`);
}

// The quick check keeps its app between runs, in node_modules/.cache: only our packages, and the
// lockfile that pins their tarballs, are installed afresh, as removing and reinstalling three hundred
// others took most of its time. The full check starts from nothing.
const quickWork = join(root, "node_modules/.cache/check-install-quick");
if (quick)
  for (const stale of ["packs", "components/package-lock.json", "components/node_modules/@editor-components"])
    rmSync(join(quickWork, stale), { recursive: true, force: true });
const work = quick ? (mkdirSync(quickWork, { recursive: true }), quickWork) : mkdtempSync(join(tmpdir(), "editor-install-"));
try {
  // The tarballs, each with the manifest it is published with.
  const tarballs = {};
  const packs = join(work, "packs");
  // The quick check packs only what its one app installs.
  const packing = quick ? ourPackages(pageEditorPackages()) : null;
  for (const { dir, manifest } of publicPackages()) {
    if (packing && !packing.has(manifest.name)) continue;
    const out = join(packs, manifest.name.split("/")[1]);
    mkdirSync(out, { recursive: true });
    const [packed] = JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", out], { cwd: dir, encoding: "utf8" }));
    run("tar", ["-xzf", join(out, packed.filename), "-C", out]);
    writeFileSync(join(out, "package/package.json"), `${JSON.stringify(publishedManifest(manifest), null, 2)}\n`);
    // Packed again with the published manifest; a tarball, as a folder would be linked rather than installed.
    const [published] = JSON.parse(
      execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", packs], { cwd: join(out, "package"), encoding: "utf8" }),
    );
    tarballs[manifest.name] = `file:${join(packs, published.filename)}`;
  }
  // A documented `@alpha` or exact pin of ours is this release's tarball, as it is in `overrides`.
  const spec = (arg) => {
    const at = arg.lastIndexOf("@");
    const name = at > 0 ? arg.slice(0, at) : arg;
    return [name, tarballs[name] ?? (at > 0 ? arg.slice(at + 1) : "latest")];
  };

  const VITE_TAILWIND =
    'import tailwindcss from "@tailwindcss/vite";\nimport react from "@vitejs/plugin-react";\nimport { fileURLToPath } from "node:url";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({\n  plugins: [react(), tailwindcss()],\n  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },\n});\n';
  const UTILS =
    'import { type ClassValue, clsx } from "clsx";\nimport { twMerge } from "tailwind-merge";\n\nexport function cn(...inputs: ClassValue[]) {\n  return twMerge(clsx(inputs));\n}\n';
  const main = (css) =>
    `import { createRoot } from "react-dom/client";\n${css ? `import "./${css}";\n` : ""}import Page from "./page";\n\ncreateRoot(document.getElementById("root")!).render(<Page />);\n`;

  /** A Vite app in `work/name` with `dependencies` and `files`, not yet installed. */
  function scaffold(name, dependencies, files, overrides = tarballs) {
    const dir = join(work, name);
    write(
      join(dir, "package.json"),
      JSON.stringify(
        {
          name: `install-check-${name}`,
          private: true,
          type: "module",
          dependencies: { react: "^19.2.0", "react-dom": "^19.2.0", ...dependencies },
          devDependencies: { vite: "^7.0.0", "@vitejs/plugin-react": "^5.0.0", typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/react-dom": "^19.2.0" },
          overrides,
        },
        null,
        2,
      ),
    );
    write(
      join(dir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          lib: ["ES2022", "DOM", "DOM.Iterable"],
          module: "ESNext",
          moduleResolution: "Bundler",
          jsx: "react-jsx",
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          types: ["vite/client"],
          baseUrl: ".",
          paths: { "@/*": ["./src/*"] },
        },
        include: ["src"],
      }),
    );
    write(join(dir, "index.html"), '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n');
    for (const [file, text] of Object.entries(files)) write(join(dir, file), text);
    return dir;
  }
  const install = (name, dir, pm = "npm") => {
    console.log(`\n${name}: installing with ${pm}`);
    // The quick check trusts the cache's package metadata; the full one asks the registry, as a new app would.
    run(pm, pm === "npm" ? ["install", "--no-audit", "--no-fund", "--loglevel=error", ...(quick ? ["--prefer-offline"] : [])] : ["install"], dir);
  };
  // The quick check type-checks; the full one builds too, and checks the built CSS's layers.
  const build = (name, dir) => {
    console.log(`${name}: type-checking${quick ? "" : " and building"}`);
    run("npx", ["tsc", "-p", "."], dir);
    if (!quick) run("npx", ["vite", "build", "--logLevel", "error"], dir);
  };
  /**
   * The registry as the site serves it, on localhost, with our packages as this release's tarballs,
   * named from an app (each is a folder of `work`) as the package managers save them, so the CLI's
   * installs match the app's overrides.
   */
  async function serveRegistry() {
    const tarball = Object.fromEntries(
      Object.entries(tarballs).map(([name, file]) => [name, `file:${relative(join(work, "app"), file.slice("file:".length))}`]),
    );
    const localDep = (dep) => {
      const [name, version] = spec(dep);
      return `${name}@${tarball[name] ?? version}`;
    };
    const served = join(work, "served");
    mkdirSync(served, { recursive: true });
    for (const file of readdirSync(registry)) {
      const item = json(join(registry, file));
      const local = (i) => ({ ...i, ...(i.dependencies && { dependencies: i.dependencies.map(localDep) }) });
      writeFileSync(join(served, file), JSON.stringify(file === "registry.json" ? { ...item, items: item.items.map(local) } : local(item)));
    }
    const server = createServer((req, res) => {
      try {
        res.end(readFileSync(join(served, new URL(req.url, "http://localhost").pathname.replace(/^\/r\//, ""))));
      } catch {
        res.statusCode = 404;
        res.end();
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { port: server.address().port, tarball, localDep, close: () => server.close() };
  }

  const pinned = (name) => `^${json(join(root, "node_modules", name, "package.json")).version}`;

  /** A shadcn app in `work/name`, not yet installed: Tailwind, components.json naming the served registry, and `page`. */
  function shadcnApp(name, { port, tarball, pm, page, overrides = tarball, dependencies = {} }) {
    const config = JSON.parse(sample("installation", "## Components", "components.json"));
    return scaffold(
      name,
      // What `shadcn init --base base` installs, which shadcn's own parts import.
      {
        tailwindcss: "^4.0.0",
        "@tailwindcss/vite": "^4.0.0",
        ...Object.fromEntries(["@base-ui/react", "class-variance-authority", "lucide-react"].map((name) => [name, pinned(name)])),
        ...dependencies,
      },
      {
        "vite.config.ts": VITE_TAILWIND,
        "src/index.css": '@import "tailwindcss";\n',
        "components.json": JSON.stringify(
          {
            $schema: "https://ui.shadcn.com/schema.json",
            // The registry composes shadcn/ui's Base UI parts (Button, Dropdown Menu, Popover…).
            style: "base-nova",
            rsc: false,
            tsx: true,
            tailwind: { config: "", css: "src/index.css", baseColor: "neutral", cssVariables: true, prefix: "" },
            aliases: { components: "@/components", utils: "@/lib/utils", ui: "@/components/ui", lib: "@/lib", hooks: "@/hooks" },
            iconLibrary: "lucide",
            registries: Object.fromEntries(Object.keys(config.registries).map((ns) => [ns, `http://127.0.0.1:${port}/r/{name}.json`])),
          },
          null,
          2,
        ),
        // pnpm reads its overrides here, and runs only the build scripts it is allowed to.
        ...(pm === "pnpm" && {
          "pnpm-workspace.yaml": `${process.env.PNPM_STORE_DIR ? `storeDir: ${JSON.stringify(process.env.PNPM_STORE_DIR)}\n` : ""}allowBuilds:\n  esbuild: true\noverrides:\n${Object.entries(
            tarball,
          )
            .map(([n, t]) => `  "${n}": "${t}"\n`)
            .join("")}`,
        }),
        "src/page.tsx": page,
        "src/main.tsx": main("index.css"),
      },
      overrides,
    );
  }
  /** The packages a registry item and the items it needs list in their `dependencies`; shadcn/ui's own (a bare name) bring none of ours. */
  function itemPackages(name, seen = new Set()) {
    if (seen.has(name)) return [];
    seen.add(name);
    const item = json(join(registry, `${name}.json`));
    return [
      ...(item.dependencies ?? []).map((dep) => spec(dep)[0]),
      ...(item.registryDependencies ?? []).filter((dep) => dep.startsWith("@editor/")).flatMap((dep) => itemPackages(dep.slice("@editor/".length), seen)),
    ];
  }

  /** The packages the page editor's registry items, and the items they need, list in their `dependencies`. */
  function pageEditorPackages() {
    const names = new Set();
    const seen = new Set();
    const visit = (name) => {
      if (seen.has(name)) return;
      seen.add(name);
      const item = json(join(registry, `${name}.json`));
      for (const dep of item.dependencies ?? []) names.add(dep.lastIndexOf("@") > 0 ? dep.slice(0, dep.lastIndexOf("@")) : dep);
      for (const dep of item.registryDependencies ?? []) if (dep.startsWith("@editor/")) visit(dep.slice("@editor/".length));
    };
    visit("page-editor");
    return names;
  }

  /**
   * Ours that installing `names` installs, with each one's dependencies and peers. An optional peer
   * counts too: unpublished, npm asks the registry for it and fails, where a release would find it.
   */
  function ourPackages(names) {
    const manifests = new Map(publicPackages().map(({ manifest }) => [manifest.name, publishedManifest(manifest)]));
    const found = new Set();
    const visit = (name) => {
      const manifest = manifests.get(name);
      if (!manifest || found.has(name)) return;
      found.add(name);
      for (const dep of [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})]) visit(dep);
    };
    for (const name of names) visit(name);
    return found;
  }

  /**
   * The Installation page's "Your shadcn parts": each Content part the editor anchors forwards
   * `anchor`, the collision props and `sticky` to its positioner and `container` to its portal, as
   * shadcn's Combobox forwards `anchor`. Applied to the files as shadcn/ui installs them; fails if
   * their shape changed, so the page's instructions are checked against what the CLI writes.
   */
  function forwardAnchors(dir) {
    const doc = sample("installation", "## Your shadcn parts", "components/ui/popover.tsx");
    const demo = readFileSync(join(root, "apps/demo/src/components/ui/popover.tsx"), "utf8");
    const content = doc.slice(doc.indexOf("function PopoverContent")).trim();
    if (!demo.includes(content)) throw new Error("installation: the PopoverContent sample differs from apps/demo's popover.tsx");
    const forwarded = ["anchor", "collisionAvoidance", "collisionBoundary", "collisionPadding", "sticky"];
    for (const [file, primitive] of [
      ["popover", "PopoverPrimitive"],
      ["dropdown-menu", "MenuPrimitive"],
      ["tooltip", "TooltipPrimitive"],
    ]) {
      const path = join(dir, "src/components/ui", `${file}.tsx`);
      if (!existsSync(path)) continue;
      let text = readFileSync(path, "utf8");
      if (text.includes("collisionBoundary")) continue;
      const replace = (pattern, to) => {
        const next = text.replace(pattern, to);
        if (next === text) throw new Error(`${file}.tsx: no ${pattern} to forward the anchor through`);
        text = next;
      };
      replace(/"sideOffset"(\s*)>\)/, `"sideOffset" | ${forwarded.map((p) => `"${p}"`).join(" | ")}$1> &\n  Pick<${primitive}.Portal.Props, "container">)`);
      replace(/(\n(\s*)sideOffset = [^,\n]+,)/, `$1${[...forwarded, "container"].map((p) => `\n$2${p},`).join("")}`);
      replace(`<${primitive}.Portal>`, `<${primitive}.Portal container={container}>`);
      replace("sideOffset={sideOffset}", `sideOffset={sideOffset} ${forwarded.map((p) => `${p}={${p}}`).join(" ")}`);
      writeFileSync(path, text);
    }
  }
  /** `shadcn add`, then the forwarding the Installation page asks of the shadcn parts it (re)wrote. */
  const shadcnIn = async (dir, args) => {
    await cli(join(root, "node_modules/.bin/shadcn"), args, dir);
    forwardAnchors(dir);
  };

  const checks = {
    // Headless parts
    headless() {
      const dir = scaffold("headless", Object.fromEntries(installArgs("installation", "## Headless parts").map(spec)), {
        "vite.config.ts":
          'import react from "@vitejs/plugin-react";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [react()] });\n',
        "src/page.tsx": sample("installation", "## Headless parts", "app/page.tsx"),
        "src/main.tsx": main(),
      });
      install("headless", dir);
      build("headless", dir);
    },

    // Third party: scripts/third-party, a package's own block, framework, completion source, embed
    // provider and paste source, type-checked against the published types, then run in jsdom.
    thirdParty() {
      const fixture = join(root, "scripts/third-party");
      const names = ["core", "basic", "extensions", "media", "embed", "autocomplete"].map((name) => `@editor-components/${name}`);
      const used = Object.fromEntries(Object.entries(tarballs).filter(([pkg]) => ourPackages(names).has(pkg)));
      const dir = scaffold(
        "third-party",
        {
          ...Object.fromEntries(names.map(spec)),
          ...Object.fromEntries(["prosemirror-model", "prosemirror-state", "prosemirror-view", "jsdom"].map((name) => [name, pinned(name)])),
        },
        {
          "vite.config.ts": 'import { defineConfig } from "vite";\n\nexport default defineConfig({ build: { ssr: "src/run.mjs", target: "node20" } });\n',
          ...Object.fromEntries(readdirSync(fixture).map((file) => [`src/${file}`, readFileSync(join(fixture, file), "utf8")])),
        },
        used,
      );
      install("third-party", dir);
      build("third-party", dir);
      run("node", ["dist/run.js"], dir);
    },

    // Components: the page editor and every item it needs, as `shadcn add` would lay them out
    components() {
      const items = new Map(json(join(registry, "registry.json")).items.map((item) => [item.name, item]));
      const needed = new Set();
      // shadcn/ui's own components (a bare name) come as the demo has them, which are shadcn's base-nova.
      const shadcn = new Set();
      const visit = (name) => {
        if (needed.has(name)) return;
        if (!items.has(name)) throw new Error(`no registry item ${name}`);
        needed.add(name);
        for (const dep of items.get(name).registryDependencies ?? []) {
          if (dep.startsWith("@editor/")) visit(dep.slice("@editor/".length));
          else if (dep !== "utils") shadcn.add(dep);
        }
      };
      visit("page-editor");
      const components = Object.fromEntries(
        [...shadcn].map((name) => [`src/components/ui/${name}.tsx`, readFileSync(join(root, `apps/demo/src/components/ui/${name}.tsx`), "utf8")]),
      );
      const dependencies = {
        clsx: "^2.1.1",
        "tailwind-merge": "^3.0.0",
        tailwindcss: "^4.0.0",
        "@tailwindcss/vite": "^4.0.0",
        ...Object.fromEntries(["@base-ui/react", "class-variance-authority", "lucide-react"].map((name) => [name, pinned(name)])),
      };
      for (const name of needed) {
        const item = json(join(registry, `${name}.json`));
        for (const dep of item.dependencies ?? []) Object.assign(dependencies, Object.fromEntries([spec(dep)]));
        for (const file of item.files) {
          const folder = file.type === "registry:ui" ? "src/components/ui" : "src/components";
          components[`${folder}/${file.path.split("/").at(-1)}`] = file.content;
        }
      }
      const dir = scaffold("components", dependencies, {
        ...components,
        "vite.config.ts": VITE_TAILWIND,
        "src/lib/utils.ts": UTILS,
        "src/globals.css": sample("installation", "## Components", "app/globals.css"),
        "src/page.tsx": sample("installation", "## Components", "app/page.tsx"),
        "src/main.tsx": main("globals.css"),
      });
      install("components", dir);
      build("components", dir);
      if (!quick) layered(dir);
    },

    // Registry: the shadcn CLI adding item after item from the `@editor` namespace
    async registry() {
      const { port, tarball, localDep, close } = await serveRegistry();
      const all = json(join(registry, "registry.json")).items.map((item) => `@editor/${item.name}`);
      // react-prosemirror's one prosemirror-view, which every copy in the app must be.
      const reactPm = json(join(root, "node_modules/@handlewithcare/react-prosemirror/package.json"));
      const view = reactPm.peerDependencies["prosemirror-view"];
      try {
        for (const pm of PACKAGE_MANAGERS.filter(installed)) {
          const name = `registry-${pm}`;
          const dir = shadcnApp(name, { port, tarball, pm, page: sample("installation", "## Components", "app/page.tsx") });
          // A lockfile of the package manager's own, which is how the CLI picks it.
          install(name, dir, pm);
          const shadcn = (args) => shadcnIn(dir, args);
          for (const page of ["installation", "message-composer"]) {
            const [, ...names] = dlxArgs(page).split(/\s+/);
            console.log(`\n${name}: shadcn add ${names.join(" ")}`);
            await shadcn(["add", ...names, "--yes", "--overwrite"]);
          }
          console.log(`\n${name}: the Code Block page's packages`);
          await cli(pm, [pm === "npm" ? "install" : "add", ...installArgs("code-block", '<TabPanel label="Headless">').map(localDep)], dir);
          // Then every other item, so each one's imports type-check against what the rest installed.
          console.log(`\n${name}: shadcn add every item`);
          await shadcn(["add", ...all, "--yes", "--overwrite"]);
          const saved = json(join(dir, "package.json")).dependencies;
          // npm saves the registry's exact version as a caret range; pnpm and Bun keep it.
          for (const [dep, version] of [
            ["prosemirror-view", view],
            [reactPm.name, reactPm.version],
          ])
            if (saved[dep] !== (pm === "npm" ? `^${version}` : version)) throw new Error(`${name}: package.json has ${dep} ${saved[dep]}, not ${version}`);
          // Then afresh, from package.json alone, as a clone or CI installs it: no lockfile to hold a version.
          console.log(`\n${name}: installing afresh, without the lockfile`);
          for (const file of ["node_modules", ...LOCKFILES]) rmSync(join(dir, file), { recursive: true, force: true });
          install(name, dir, pm);
          const views = copiesOf(join(dir, "node_modules"), "prosemirror-view");
          if (views.size !== 1 || !views.has(view)) throw new Error(`${name}: prosemirror-view ${[...views].join(", ")}; react-prosemirror needs only ${view}`);
          build(name, dir);
          layered(dir);
        }
      } finally {
        close();
      }
    },

    // Recipes: each app recreation alone, in an app of its own
    async recipes() {
      const blocks = json(join(registry, "registry.json"))
        .items.filter((item) => item.files.some((file) => file.path.startsWith("registry/blocks/")))
        .map((item) => item.name);
      const unlisted = blocks.filter((block) => !(block in RECIPES)).concat(Object.keys(RECIPES).filter((block) => !blocks.includes(block)));
      if (unlisted.length) throw new Error(`recipes: RECIPES and the registry's blocks differ on ${unlisted.join(", ")}`);
      const { port, tarball, close } = await serveRegistry();
      try {
        for (const [block, recipePage] of Object.entries(RECIPES)) {
          const name = `recipe-${block}`;
          // npm refuses an override of an optional peer nothing installs: the app holds what the block's
          // packages reach, and only those are overridden.
          const used = Object.fromEntries(Object.entries(tarball).filter(([pkg]) => ourPackages(itemPackages(block)).has(pkg)));
          const dir = shadcnApp(name, { port, tarball, pm: "npm", page: recipePage, overrides: used, dependencies: used });
          install(name, dir);
          console.log(`\n${name}: shadcn add @editor/${block}`);
          await shadcnIn(dir, ["add", `@editor/${block}`, "--yes"]);
          build(name, dir);
          layered(dir);
          // Five apps' node_modules at once would fill the disk; each goes once it has built.
          if (!keep) rmSync(dir, { recursive: true, force: true });
        }
      } finally {
        close();
      }
    },
  };
  if (only && !(only in checks)) throw new Error(`--only: no check ${only}; one of ${Object.keys(checks).join(", ")}`);
  for (const [name, check] of Object.entries(checks)) if (!only || only === name) await check();
  console.log(`\nThe documented quickstarts install, type-check${quick ? "" : " and build"}.`);
} finally {
  if (keep || quick) console.log(`Left in ${work}`);
  else rmSync(work, { recursive: true, force: true });
}

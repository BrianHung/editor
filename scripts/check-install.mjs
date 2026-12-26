// Installs the documented quickstarts into fresh apps as a user would, once this release is on npm,
// then type-checks and builds each; fails on any error. Run after `npm run build:packages`.
//
// The packages are this release's tarballs, served by a local npm registry (scripts/local-registry.mjs)
// that proxies everything else to npm, so every install resolves `@editor-components/*@<version>`
// the way it will once the version is published: no `file:` overrides, and the shadcn registry
// served as the site serves it, unchanged. First, every version the registry's items name must
// resolve there (scripts/check-registry-versions.mjs).
//
// - Headless: the Installation page's "Headless parts" sample, with the packages it names.
// - Third party: scripts/third-party, each extension point a package of its own uses (a media block
//   in `MediaBlockAttrs`, a framework in `ComponentTypes`, a completion source, an embed provider, a
//   paste source), type-checked against the published types, then run once in jsdom.
// - Components: the page editor as its Manual tab adds it: every registry item it needs, copied where
//   shadcn puts them, the packages the registry pins, and the Installation page's CSS and page.
// - Registry: with npm, pnpm and Bun, each that is installed, a Vite app and a Next.js app made by
//   `shadcn init --base base`, untouched but for the `@editor` namespace in components.json. The
//   shadcn CLI adds the Installation page's item (the page editor), the Message Composer's and the
//   Link Popover's, and the Recipes page's block, in one `add`, then a page renders the page editor, the message
//   composer and the block, and the app's own `build` type-checks and builds it. No file the CLI
//   wrote is edited, the CSS file included: with npm, each app is served and must show the CSS the
//   items wrote applied (`stylesApplied`). The Next.js app with npm adds the Editor item too, and
//   its server's HTML must hold the page editor's and the Editor's first documents, which the
//   browser then hydrates with no error (`serverRendered`). The Vite app with npm then adds every other item, so each one's imports
//   type-check against what the rest installed, and is served showing the page editor and the Notion
//   block, screenshotted light and under shadcn's own `.dark` with no `color-scheme`: it fails unless
//   both are dark there (`parity`), then shows the Editor item alone, typed in, a word made bold and
//   undone, and its `/` menu opened (`editorInUse`). Each Vite app is then installed afresh from its
//   package.json alone, without the lockfile. Any install that fails to resolve fails the check, as
//   does prosemirror-view or react-prosemirror saved at another version than the registry's, a
//   second prosemirror-view after any install or `shadcn add` (in every check, `--quick` too), or
//   the built CSS putting Tailwind's utilities under the editor's.
// - One after another: in a fresh app, the Editor item, then every other item's `add` as a dry run
//   with no TTY, which must write what the first wrote: no file it would ask to overwrite.
// - Recipes: each app recreation (`notion-page`, `slack-composer`, …) added alone to a fresh app with
//   npm, as its docs page says, then a page that renders it type-checked and built. The fresh apps
//   are one app installed once and cloned (copy-on-write where the disk can), as the install before
//   any item is the same for each.
// `--keep` leaves the apps in place and prints where; `--only <check>` runs one of them, and `--pm` and
// `--template` (`npm,pnpm`, `vite`) narrow the registry's apps. The apps go
// under the system's temporary folder (`TMPDIR`), and each goes once it has built.
// `--quick`, the landing gate's, checks the Components app alone: npm, the page editor's items,
// type-checked, in an app kept between runs. Package managers cache where scripts/caches.mjs says.
//
// The apps are independent, so `--jobs <n>` makes that many at once (3: most of an app's time is
// waiting on installs and builds, which three share a laptop's cores and a CI runner's four with),
// the longest first, and every command is bounded by `--step-minutes` (10): one that hangs (a
// stalled download, a prompt) fails, naming itself, instead of running out the CI job. What npm
// answers is kept for the run (`startRegistry`'s `cache`), so each package's metadata and tarball
// crosses the network once, whichever app and package manager asks. The time each app took is
// printed at the end.
import { execFile, execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
import { unresolvable } from "./check-registry-versions.mjs";
import { startRegistry } from "./local-registry.mjs";
import { cacheEnv } from "./caches.mjs";
import { publicPackages, publishedManifest, root } from "./manifest.mjs";
import { plan, settled } from "./plan.ts";

Object.assign(process.env, cacheEnv());

const keep = process.argv.includes("--keep");
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const quick = process.argv.includes("--quick");
const only = quick ? "components" : option("--only");
const site = join(root, "apps/site");
const registry = join(root, "apps/demo/public/r");
const shadcnBin = join(root, "node_modules/.bin/shadcn");
const jobs = Number(option("--jobs") ?? 3);
const stepMinutes = Number(option("--step-minutes") ?? 10);
/** Runs at most `n` of the tasks it is given at once, each as a slot frees. */
const limit = (n) => {
  let running = 0;
  const waiting = [];
  const next = () => {
    if (running >= n || !waiting.length) return;
    running++;
    const { task, resolve, reject } = waiting.shift();
    task()
      .then(resolve, reject)
      .finally(() => {
        running--;
        next();
      });
  };
  return (task) =>
    new Promise((resolve, reject) => {
      waiting.push({ task, resolve, reject });
      next();
    });
};
/** Runs a task when a slot is free. */
const slot = limit(jobs);
/** How long each app took, for the summary at the end. */
const took = [];
/** `task`, timed under `name`. */
const timed = (name, task) => async () => {
  const started = Date.now();
  try {
    return await task();
  } finally {
    took.push({ name, minutes: (Date.now() - started) / 60_000 });
  }
};
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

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

/** The item names of the first `shadcn add` on `page`. */
function addArgs(page) {
  const text = readFileSync(join(site, "content/docs", page, "index.mdx"), "utf8");
  const m = /<PackageManagers dlx="shadcn@latest add ([^"]+)" \/>/.exec(text);
  if (!m) throw new Error(`${page}: no shadcn add`);
  return m[1].split(/\s+/);
}

/** The package managers the registry is installed with, each if it is on this machine. */
const PACKAGE_MANAGERS = (option("--pm") ?? "npm,pnpm,bun").split(",").filter((pm) => {
  try {
    execFileSync(pm, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
});
const LOCKFILES = ["package-lock.json", "pnpm-lock.yaml", "bun.lock", "bun.lockb"];
/** The registry check's apps: each package manager with each template. */
const REGISTRY_APPS = PACKAGE_MANAGERS.flatMap((pm) => (option("--template") ?? "vite,next").split(",").map((template) => ({ pm, template })));

/** Each recipe, and a page that renders its component as its docs page does. */
const renderPage = (block, component, props = "") =>
  `import { ${component} } from "@/components/${block}";\n\nexport default function Page() {\n  return <${component}${props} />;\n}\n`;
const onSend = " onSend={(message) => console.log(message.doc.toJSON())}";
const RECIPES = {
  "notion-page": renderPage("notion-page", "NotionPage"),
  "linear-issue": renderPage("linear-issue", "LinearIssue"),
  "slack-composer": renderPage("slack-composer", "SlackComposer", onSend),
  "chatgpt-composer": renderPage("chatgpt-composer", "ChatGPTComposer", onSend),
  "claude-composer": renderPage("claude-composer", "ClaudeComposer", onSend),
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

/** The built page's stylesheets in the order it links them: Vite's `dist/index.html`, Next.js's prerendered `/`. */
function stylesheets(dir) {
  const pages = [
    [join(dir, "dist/index.html"), (href) => join(dir, "dist", href)],
    [join(dir, ".next/server/app/index.html"), (href) => join(dir, ".next", href.replace(/^\/_next\//, ""))],
  ];
  const [html, file] = pages.find(([page]) => existsSync(page)) ?? [];
  if (!html) throw new Error(`${dir}: no built page to read the stylesheets of`);
  return [...readFileSync(html, "utf8").matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => readFileSync(file(m[1]), "utf8"));
}

/** Fails unless the built CSS, as the page loads it, puts the editor's layers between Tailwind's base and its utilities. */
function layered(dir) {
  const css = stylesheets(dir).join("\n");
  // Layers stack in the order they are first named, in a statement or a block.
  const order = [...new Set([...css.matchAll(/@layer\s+([^;{]+)[;{]/g)].flatMap((m) => m[1].split(",").map((name) => name.trim().split(".")[0])))];
  const at = (layer) => order.indexOf(layer);
  if (!(at("base") >= 0 && at("base") < at("editor-components") && at("editor-components") < at("utilities")))
    throw new Error(`${dir}: the CSS's layers are ${order.join(", ")}; the editor's must be after base and before utilities`);
}

// The quick check keeps its app between runs, in node_modules/.cache: only our packages, and the
// lockfile that pins them, are installed afresh, as removing and reinstalling three hundred others
// took most of its time. The full check starts from nothing.
const quickWork = join(root, "node_modules/.cache/check-install-quick");
if (quick)
  for (const stale of ["packs", "components/package-lock.json", "components/node_modules/@editor-components"])
    rmSync(join(quickWork, stale), { recursive: true, force: true });
/** Ours the page editor's registry items (and the items they need) install, with each one's dependencies and peers. */
function pageEditorPackages() {
  const manifests = new Map(publicPackages().map(({ manifest }) => [manifest.name, publishedManifest(manifest)]));
  const found = new Set();
  const add = (name) => {
    const manifest = manifests.get(name);
    if (!manifest || found.has(name)) return;
    found.add(name);
    for (const dep of [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})]) add(dep);
  };
  const seen = new Set();
  const visit = (item) => {
    if (seen.has(item)) return;
    seen.add(item);
    const { dependencies = [], registryDependencies = [] } = json(join(registry, `${item}.json`));
    for (const dep of dependencies) add(dep.lastIndexOf("@") > 0 ? dep.slice(0, dep.lastIndexOf("@")) : dep);
    for (const dep of registryDependencies) if (dep.startsWith("@editor/")) visit(dep.slice("@editor/".length));
  };
  visit("page-editor");
  return found;
}
const work = quick ? (mkdirSync(quickWork, { recursive: true }), quickWork) : mkdtempSync(join(tmpdir(), "editor-install-"));
const tidy = (dir) => keep || quick || rmSync(dir, { recursive: true, force: true });
let server;
try {
  // The tarballs, each packed with the manifest it is published with.
  const packs = join(work, "packs");
  // The quick check packs only what its one app installs.
  const packing = quick ? pageEditorPackages() : null;
  const packages = publicPackages()
    .filter(({ manifest }) => !packing || packing.has(manifest.name))
    .map(({ dir, manifest }) => {
      const out = join(packs, manifest.name.split("/")[1]);
      mkdirSync(out, { recursive: true });
      const [packed] = JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", out], { cwd: dir, encoding: "utf8" }));
      execFileSync("tar", ["-xzf", join(out, packed.filename), "-C", out]);
      const published = publishedManifest(manifest);
      writeFileSync(join(out, "package/package.json"), `${JSON.stringify(published, null, 2)}\n`);
      const [repacked] = JSON.parse(
        execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", packs], { cwd: join(out, "package"), encoding: "utf8" }),
      );
      return { manifest: published, tarball: join(packs, repacked.filename) };
    });
  const version = packages[0].manifest.version;
  // The registry's JSON as the site serves it, at `/r/`.
  const served = (rest) => {
    const file = join(registry, rest);
    return /^[\w-]+\.json$/.test(rest) && existsSync(file) ? readFileSync(file) : null;
  };
  // The quick check's folder is kept between runs, and npm's answers mustn't be.
  rmSync(join(work, "upstream"), { recursive: true, force: true });
  server = await startRegistry(packages, { files: { "/r/": served }, cache: join(work, "upstream") });
  const npmRegistry = `${server.url}/`;

  const missing = quick ? [] : await unresolvable(server.url);
  if (missing.length) throw new Error(`The registry's items depend on versions this release doesn't have:\n  ${missing.join("\n  ")}`);

  /** The environment every install runs in: the local registry, and the package manager that runs the CLI, as `pnpm dlx` would say. */
  const env = (pm = "npm") => ({
    ...process.env,
    npm_config_registry: npmRegistry,
    NPM_CONFIG_REGISTRY: npmRegistry,
    // pnpm 12 ignores npm_config_registry and reads only its own prefix.
    pnpm_config_registry: npmRegistry,
    BUN_CONFIG_REGISTRY: npmRegistry,
    // Bun caches a tarball by its name and version, and ours keep their version while their contents
    // change, so the full check gives Bun a cache of its own run, as a new machine would have.
    ...(quick ? {} : { BUN_INSTALL_CACHE_DIR: join(work, "bun-cache") }),
    npm_config_user_agent: `${pm}/${execFileSync(pm, ["--version"], { encoding: "utf8" }).trim()} node/${process.version}`,
    npm_config_audit: "false",
    npm_config_fund: "false",
    npm_config_update_notifier: "false",
  });
  /**
   * Runs `cmd`, echoing it unless `quiet`, and resolves to what it printed; fails if it fails, or if
   * the tree didn't resolve (the CLI may carry on).
   */
  async function run(cmd, args, cwd, pm = "npm", { quiet = false, tmp = null } = {}) {
    const line = [cmd.split("/").at(-1), ...args].join(" ");
    // Apps run side by side: each command's output comes whole, under the app it is for.
    const where = cwd === work ? "" : `[${basename(cwd)}] `;
    const timeout = stepMinutes * 60_000;
    const started = Date.now();
    const { stdout, stderr } = await promisify(execFile)(cmd, args, {
      cwd,
      env: tmp ? { ...env(pm), TMPDIR: tmp } : env(pm),
      maxBuffer: 1 << 26,
      timeout,
    }).catch((error) => {
      console.error(`\n${where}$ ${line}\n`, error.stdout, error.stderr);
      if (error.killed) throw new Error(`${where}${line}: still running after ${stepMinutes} minutes, so stopped`);
      throw error;
    });
    // Stopped at the limit, a CLI may catch the signal and exit 0 with its work half done (an install cut off).
    if (Date.now() - started >= timeout) throw new Error(`${where}${line}: still running after ${stepMinutes} minutes, so stopped`);
    if (!quiet) process.stdout.write(`\n${where}$ ${line} (${((Date.now() - started) / 1000).toFixed(0)}s)\n${stdout}${stderr}`);
    if (/ERESOLVE|Could not resolve dependency|Failed to install|ERR_PNPM|error: .*failed to resolve/i.test(stdout + stderr))
      throw new Error(`${cmd} ${args.join(" ")}: the dependencies didn't resolve`);
    return stdout + stderr;
  }
  // The quick check trusts the cache's metadata for what isn't ours; the full one asks, as a new app would.
  const install = async (dir, pm = "npm") => {
    await run(pm, ["install", ...(quick && pm === "npm" ? ["--prefer-offline"] : [])], dir, pm);
    await oneView(dir, pm);
  };
  /**
   * Fails unless the app has one prosemirror-view, and with react-prosemirror the one its release
   * peers on: a second copy breaks node views and `instanceof` across the two.
   */
  async function oneView(dir, pm) {
    const views = copiesOf(join(dir, "node_modules"), "prosemirror-view");
    const reactPm = join(dir, "node_modules/@handlewithcare/react-prosemirror/package.json");
    const view = existsSync(reactPm) ? json(reactPm).peerDependencies["prosemirror-view"] : null;
    if (views.size > 1 || (view && !views.has(view)))
      throw new Error(`${dir}: prosemirror-view ${[...views].join(", ")}${view ? `; react-prosemirror needs only ${view}` : ""}`);
    // npm's own view of the tree, as a person debugging it would run it: an unmet peer fails it.
    if (pm === "npm" && views.size) await run("npm", ["ls", "prosemirror-view", "--all"], dir);
  }
  const runScript = (dir, pm, script) => run(pm, ["run", script], dir, pm);

  const VITE_TAILWIND =
    'import tailwindcss from "@tailwindcss/vite";\nimport react from "@vitejs/plugin-react";\nimport { fileURLToPath } from "node:url";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({\n  plugins: [react(), tailwindcss()],\n  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },\n});\n';
  const UTILS =
    'import { type ClassValue, clsx } from "clsx";\nimport { twMerge } from "tailwind-merge";\n\nexport function cn(...inputs: ClassValue[]) {\n  return twMerge(clsx(inputs));\n}\n';
  const main = (css) =>
    `import { createRoot } from "react-dom/client";\n${css ? `import "./${css}";\n` : ""}import Page from "./page";\n\ncreateRoot(document.getElementById("root")!).render(<Page />);\n`;
  const installed = (name) => `^${json(join(root, "node_modules", name, "package.json")).version}`;
  // A documented name of ours installs this release, as `latest` will be once it is published.
  const spec = (arg) => {
    const at = arg.lastIndexOf("@");
    return at > 0 ? [arg.slice(0, at), arg.slice(at + 1)] : [arg, "latest"];
  };

  /** A Vite app in `work/name` with `dependencies` and `files`, not yet installed. */
  function scaffold(name, dependencies, files) {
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
  /** A copy of the app at `from` in `to`, its node_modules included: cloned where the disk can (APFS, Btrfs, XFS), copied elsewhere. */
  async function clone(from, to) {
    const args = process.platform === "darwin" ? ["-c", "-R"] : ["-R", "--reflink=auto"];
    await promisify(execFile)("cp", [...args, from, to]).catch(() => promisify(execFile)("cp", ["-R", from, to]));
  }

  // The quick check type-checks; the full one builds too.
  const build = async (dir) => {
    await run("npx", ["tsc", "-p", "."], dir);
    if (!quick) await run("npx", ["vite", "build", "--logLevel", "error"], dir);
  };

  /** components.json's `registries`, as the Installation page names them, at the local registry's `/r/`. */
  const registries = () =>
    Object.fromEntries(
      Object.keys(JSON.parse(sample("installation", "## Components", "components.json")).registries).map((ns) => [ns, `${server.url}/r/{name}.json`]),
    );

  /** A shadcn app in `work/name` by hand, not yet installed: Tailwind, components.json naming the registry, and `page`. */
  function shadcnApp(name, page) {
    return scaffold(
      name,
      // What `shadcn init --base base` installs, which shadcn's own parts import.
      {
        tailwindcss: "^4.0.0",
        "@tailwindcss/vite": "^4.0.0",
        ...Object.fromEntries(["@base-ui/react", "class-variance-authority", "lucide-react"].map((dep) => [dep, installed(dep)])),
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
            registries: registries(),
          },
          null,
          2,
        ),
        "src/page.tsx": page,
        "src/main.tsx": main("index.css"),
      },
    );
  }

  /**
   * An app as `shadcn init` makes it with `pm`, from `template` (`vite`, `next`), with the registry
   * named in its components.json: the one change the Installation page asks for.
   */
  async function initApp(name, template, pm) {
    // A temporary folder of its own: the CLI clones its template to one named for the millisecond, which two inits at once can share.
    const tmp = join(work, `${name}-tmp`);
    mkdirSync(tmp, { recursive: true });
    await run(shadcnBin, ["init", "--template", template, "--base", "base", "--preset", "nova", "--name", name, "--no-monorepo", "--yes"], work, pm, { tmp });
    rmSync(tmp, { recursive: true, force: true });
    const dir = join(work, name);
    const config = json(join(dir, "components.json"));
    writeFileSync(join(dir, "components.json"), `${JSON.stringify({ ...config, registries: registries() }, null, 2)}\n`);
    // pnpm runs only the build scripts it is allowed to; Next.js's and Tailwind's need theirs.
    if (pm === "pnpm")
      writeFileSync(
        join(dir, "pnpm-workspace.yaml"),
        (process.env.PNPM_STORE_DIR ? `storeDir: ${JSON.stringify(process.env.PNPM_STORE_DIR)}\n` : "") +
          "allowBuilds:\n  esbuild: true\n  sharp: true\n  '@tailwindcss/oxide': true\n  unrs-resolver: true\n",
      );
    return dir;
  }

  /**
   * Items added one after another, as a reader follows the docs: after the Editor item, each other
   * item's `add` would write every file the first wrote byte for byte, so the CLI never asks to
   * overwrite one, which with no TTY (a script, CI) it skips without a word. Each is a dry run, from
   * an app with no TTY. A shadcn/ui file of its own whose only change is its leading `"use client"`
   * is said and let pass: the CLI strips that line from every other such file in a run, by a global
   * RegExp's `lastIndex` (@shadcn/registry's transform-rsc), so which it keeps depends on the order.
   */
  async function oneAfterAnother(base) {
    const dir = join(work, "one-after-another");
    await clone(base, dir);
    await run(shadcnBin, ["add", "@editor/editor", "--yes"], dir);
    const { items } = json(join(registry, "registry.json"));
    // shadcn/ui's own files, which the items name bare (`popover`), at the path the CLI puts them.
    const theirs = new Set(
      items
        .flatMap((item) => item.registryDependencies ?? [])
        .filter((dep) => !dep.includes("/"))
        .map((dep) => `src/components/ui/${dep}.tsx`),
    );
    const asked = [];
    const upstream = new Set();
    for (const { name } of items.filter((item) => item.name !== "editor")) {
      const add = (...args) => run(shadcnBin, ["add", `@editor/${name}`, ...args], dir, "npm", { quiet: true });
      for (const [, file] of (await add("--dry-run")).matchAll(/~ (\S+)\s+overwrite/g)) {
        // The diff's own lines, which the CLI sets in its box (`│ │ `), past its header.
        const changed = (await add("--diff", file))
          .split("\n")
          .flatMap((line) => /^│ │ ([-+].*)$/.exec(line)?.slice(1) ?? [])
          .filter((line) => !/^(?:---|\+\+\+) [ab]\//.test(line) && line.slice(1).trim());
        if (theirs.has(file) && changed.length && changed.every((line) => line.slice(1).trim() === '"use client"')) upstream.add(file);
        else asked.push(`${name}: ${file}\n    ${changed.join("\n    ")}`);
      }
    }
    if (upstream.size)
      console.log(`\none after another: shadcn/ui's ${[...upstream].join(", ")} differ only in their leading "use client", the CLI's own (transform-rsc)`);
    if (asked.length) throw new Error(`Added after the Editor item, these would ask to overwrite a file the first add wrote:\n  ${asked.join("\n  ")}`);
    console.log(`\none after another: after the Editor item, ${items.length - 1} items each write what was there`);
    tidy(dir);
  }

  /** The built app at `dir` served by `vite preview` (or `next start`), and a browser, for `use(browser, url)`; both stopped after. */
  async function inBrowser(dir, name, use, template = "vite") {
    const { chromium } = await import("playwright");
    // CI's build job installs no browsers (the e2e job's are on another machine); a no-op where they are
    if (process.env.CI || !existsSync(chromium.executablePath())) {
      const deps = process.env.CI && process.platform === "linux" ? ["--with-deps"] : [];
      await run("npx", ["playwright", "install", ...deps, "chromium"], root);
    }
    const port = 4800 + Math.floor(Math.random() * 400);
    const serve = template === "next" ? ["next", "start", "--port", String(port)] : ["vite", "preview", "--port", String(port), "--strictPort"];
    const preview = spawn(join(dir, "node_modules/.bin", serve[0]), serve.slice(1), { cwd: dir, env: env("npm"), stdio: "ignore", detached: true });
    let browser;
    try {
      // ready when it answers: what vite prints differs where colors are forced (CI bolds the port)
      let exited;
      preview.on("exit", (code) => (exited = code ?? "signal"));
      for (const start = Date.now(); ; await new Promise((r) => setTimeout(r, 250))) {
        if (exited !== undefined) throw new Error(`${name}: ${serve[0]} exited (${exited})`);
        if (Date.now() - start > 60_000) throw new Error(`${name}: ${serve[0]} didn't start`);
        const answered = await fetch(`http://localhost:${port}/`).then(
          (r) => r.ok,
          () => false,
        );
        if (answered) break;
      }
      browser = await chromium.launch();
      await use(browser, `http://localhost:${port}/`);
    } finally {
      await browser?.close();
      try {
        process.kill(-preview.pid, "SIGTERM");
      } catch {}
    }
  }

  /**
   * The CSS the CLI wrote, applied in the stock app with no file edited by hand: the page editor's
   * grid (its item's CSS), the editor's variables (init's imports) and the text's classes (Tailwind
   * found `components/editor-text.ts`, so a heading is larger than its paragraph).
   */
  async function stylesApplied(dir, name, template) {
    await inBrowser(
      dir,
      name,
      async (browser, url) => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await page.goto(url);
        const text = page.locator('[data-slot="editor-content"][data-page]').first();
        // the heading, not just the page: a Vite app draws it only once its script runs
        await text.locator("h1").first().waitFor({ timeout: 30_000 });
        const styles = await text.evaluate((element) => {
          const size = (selector) => Number.parseFloat(getComputedStyle(element.querySelector(selector) ?? element).fontSize);
          return {
            display: getComputedStyle(element).display,
            selected: getComputedStyle(element).getPropertyValue("--editor-selected").trim(),
            heading: size("h1"),
            paragraph: size("p"),
          };
        });
        await page.close();
        const unstyled = [
          styles.display !== "grid" && `the page isn't a grid (display: ${styles.display}): the page editor's CSS is missing`,
          !styles.selected && "--editor-selected is unset: init's imports are missing",
          !(styles.heading > styles.paragraph) && `a heading is ${styles.heading}px beside ${styles.paragraph}px text: the text's classes aren't built`,
        ].filter(Boolean);
        if (unstyled.length) throw new Error(`${name}: as the CLI left it, ${unstyled.join("; ")}`);
      },
      template,
    );
    console.log(`\n${name}: the CSS the CLI wrote is applied`);
  }

  /**
   * The Editor item in the stock app, used as a person would: typed in, a word made bold with the
   * key and undone, and `/` opening the block menu.
   */
  async function editorInUse(dir, name) {
    await inBrowser(dir, name, async (browser, url) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(url);
      const text = page.getByRole("textbox", { name: "Text" });
      await text.waitFor({ timeout: 30_000 });
      await text.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" typed");
      for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
      await page.keyboard.press("ControlOrMeta+b");
      const bold = text.locator("strong", { hasText: "typed" });
      await bold.waitFor({ timeout: 5_000 });
      await page.keyboard.press("ControlOrMeta+z");
      await bold.waitFor({ state: "detached", timeout: 5_000 });
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.type("/");
      await page.locator("[data-slot=slash-menu]").waitFor({ timeout: 5_000 });
      await page.keyboard.press("Escape");
      if (!(await text.textContent())?.includes("typed")) throw new Error(`${name}: the Editor lost what was typed`);
      if (errors.length) throw new Error(`${name}: the Editor's page threw: ${errors.join("; ")}`);
      await page.close();
    });
    console.log(`\n${name}: the Editor item types, formats, undoes and opens its / menu`);
  }

  /**
   * The first paint is the document the editor hydrates to: the Next.js server's HTML holds the page
   * editor's first heading and the Editor item's first paragraph, each in its text, and the browser
   * hydrates both pages with no error (a mismatch is one, in a production build too).
   */
  async function serverRendered(dir, name) {
    await inBrowser(
      dir,
      name,
      async (browser, url) => {
        for (const [path, text] of [
          ["", "Launch plan"],
          ["editor", "Hello"],
        ]) {
          const html = await fetch(url + path).then((response) => response.text());
          if (!new RegExp(`data-slot="editor-content"[^]*?>${text}<`).test(html))
            throw new Error(`${name}: the server's HTML for /${path} doesn't hold "${text}" in the editor's text`);
          const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
          await page.goto(url + path, { waitUntil: "networkidle" });
          await page.locator('[data-slot="editor-content"][contenteditable="true"]').first().waitFor({ timeout: 30_000 });
          if (errors.length) throw new Error(`${name}: /${path} logged as it hydrated: ${errors.join("; ")}`);
          await page.close();
        }
      },
      "next",
    );
    console.log(`\n${name}: the server renders the page editor's and the Editor's documents, and both hydrate with no error`);
  }

  /**
   * The looks in the stock app, as a shadcn app shows them: the built app served, the Installation
   * page's page editor and the Recipes block screenshotted light and then dark, where dark is shadcn's
   * own switch, the `dark` class on <html>, with no `color-scheme` set. Under `.dark` alone each must
   * draw a dark page with light text: a look whose dark values follow `color-scheme` (`light-dark()`)
   * stays white there. The screenshots are left in `<work>/parity` (and copied beside the round's
   * visual audit when its folder is there).
   */
  async function parity(dir, name) {
    const out = join(work, "parity");
    mkdirSync(out, { recursive: true });
    const failures = [];
    await inBrowser(dir, name, async (browser, url) => {
      for (const scheme of ["light", "dark"]) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await page.goto(url);
        if (scheme === "dark") await page.evaluate(() => document.documentElement.classList.add("dark"));
        await page.locator(".style-notion [contenteditable]").first().waitFor({ timeout: 30_000 });
        await page.waitForTimeout(500);
        await page.screenshot({ path: join(out, `${name}-${scheme}.png`), fullPage: true });
        for (const [part, selector] of [
          ["page-editor", '[aria-label="Page text"]'],
          ["notion-page", ".style-notion"],
        ]) {
          const target = page.locator(selector).first();
          await target.screenshot({ path: join(out, `${name}-${part}-${scheme}.png`) });
          // The part's own colors, as luminance: what its look's `--background` and `--foreground` are where
          // it is (a look's page may paint none of its own and show the app's), what paints behind it (its
          // own background, or the nearest ancestor's that isn't transparent) and its text's.
          const measured = await target.evaluate((element) => {
            const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
            const rgba = (color) => {
              context.clearRect(0, 0, 1, 1);
              context.fillStyle = color;
              context.fillRect(0, 0, 1, 1);
              return [...context.getImageData(0, 0, 1, 1).data];
            };
            const luminance = (color) => {
              const [r, g, b] = rgba(color);
              const linear = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
              return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
            };
            const probe = element.appendChild(document.createElement("span"));
            probe.style.cssText = "position:absolute;background:var(--background);color:var(--foreground)";
            const look = getComputedStyle(probe);
            const variables = { background: luminance(look.backgroundColor), foreground: luminance(look.color) };
            probe.remove();
            let behind = element;
            while (behind && rgba(getComputedStyle(behind).backgroundColor)[3] === 0) behind = behind.parentElement;
            const editable = element.matches("[contenteditable]") ? element : element.querySelector("[contenteditable]");
            return {
              ...variables,
              painted: luminance(behind ? getComputedStyle(behind).backgroundColor : "#fff"),
              text: luminance(getComputedStyle(editable ?? element).color),
              colorScheme: getComputedStyle(element).colorScheme,
            };
          });
          console.log(`${name} ${part} ${scheme}: ${JSON.stringify(measured, (_, v) => (typeof v === "number" ? Number(v.toFixed(3)) : v))}`);
          const dark = scheme === "dark";
          for (const what of ["background", "painted"])
            if (dark ? measured[what] >= 0.2 : measured[what] <= 0.6) failures.push(`${part} ${scheme}: its ${what} luminance is ${measured[what].toFixed(2)}`);
          for (const what of ["foreground", "text"])
            if (dark ? measured[what] <= 0.4 : measured[what] >= 0.2) failures.push(`${part} ${scheme}: its ${what} luminance is ${measured[what].toFixed(2)}`);
        }
        await page.close();
      }
    });
    const audit = "/Volumes/870 Evo 1TB/brian/visual-shots/looks4";
    if (existsSync(dirname(audit))) cpSync(out, join(audit, "install-parity"), { recursive: true });
    console.log(`\n${name}: the looks' screenshots, light and under .dark, are in ${out}`);
    if (failures.length) throw new Error(`${name}: in the stock shadcn app, light and dark by .dark alone (no color-scheme), ${failures.join("; ")}`);
  }

  const checks = {
    // Headless parts
    async headless() {
      const dir = scaffold("headless", Object.fromEntries(installArgs("installation", "## Parts").map(spec)), {
        "vite.config.ts":
          'import react from "@vitejs/plugin-react";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [react()] });\n',
        "src/page.tsx": sample("installation", "## Parts", "app/page.tsx"),
        "src/main.tsx": main(),
      });
      await install(dir);
      await build(dir);
      tidy(dir);
    },

    // Third party: scripts/third-party, a package's own block, framework, completion source, embed
    // provider and paste source, type-checked against the published types, then run in jsdom.
    async thirdParty() {
      const fixture = join(root, "scripts/third-party");
      const names = ["core", "basic", "extensions", "media", "embed", "autocomplete"].map((name) => `@editor-components/${name}`);
      const dir = scaffold(
        "third-party",
        {
          ...Object.fromEntries(names.map((name) => [name, version])),
          ...Object.fromEntries(["prosemirror-model", "prosemirror-state", "prosemirror-view", "jsdom"].map((name) => [name, installed(name)])),
        },
        {
          "vite.config.ts": 'import { defineConfig } from "vite";\n\nexport default defineConfig({ build: { ssr: "src/run.mjs", target: "node20" } });\n',
          ...Object.fromEntries(readdirSync(fixture).map((file) => [`src/${file}`, readFileSync(join(fixture, file), "utf8")])),
        },
      );
      await install(dir);
      await build(dir);
      await run("node", ["dist/run.js"], dir);
      tidy(dir);
    },

    // Components: the page editor and every item it needs, as `shadcn add` would lay them out
    async components() {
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
        ...Object.fromEntries(["@base-ui/react", "class-variance-authority", "lucide-react"].map((dep) => [dep, installed(dep)])),
      };
      // The CSS each item's Manual tab lists: its `@import`s after the page's, its rules after those.
      const imports = [];
      const rules = [];
      const cssText = (css, indent = "") =>
        Object.entries(css)
          .map(([key, value]) =>
            typeof value === "string"
              ? `${indent}${key}: ${value};`
              : key.startsWith("@") && !Object.keys(value).length
                ? `${indent}${key};`
                : `${indent}${key} {\n${cssText(value, `${indent}  `)}\n${indent}}`,
          )
          .join("\n");
      for (const name of needed) {
        const item = json(join(registry, `${name}.json`));
        for (const [key, value] of Object.entries(item.css ?? {}))
          if (key.startsWith("@import")) imports.push(`${key};`);
          else if (!key.startsWith("@layer ") || Object.keys(value).length) rules.push(cssText({ [key]: value }));
        for (const dep of item.dependencies ?? []) Object.assign(dependencies, Object.fromEntries([spec(dep)]));
        for (const file of item.files) {
          const folder = { "registry:ui": "src/components/ui", "registry:lib": "src/lib" }[file.type] ?? "src/components";
          components[`${folder}/${file.path.split("/").at(-1)}`] = file.content;
        }
      }
      const dir = scaffold("components", dependencies, {
        ...components,
        "vite.config.ts": VITE_TAILWIND,
        "src/lib/utils.ts": UTILS,
        // under app/, as the page names it
        "src/app/globals.css": [sample("installation", "## Components", "app/globals.css").trimEnd(), ...new Set(imports), "", ...rules, ""].join("\n"),
        "src/page.tsx": sample("installation", "## Components", "app/page.tsx"),
        "src/main.tsx": main("app/globals.css"),
      });
      await install(dir);
      await build(dir);
      if (!quick) layered(dir);
      tidy(dir);
    },

    // Registry: `shadcn init` apps, then the CLI adding item after item from the `@editor` namespace
    async registry() {
      const all = json(join(registry, "registry.json")).items.map((item) => `@editor/${item.name}`);
      // react-prosemirror's one prosemirror-view, which every copy in the app must be.
      const reactPm = json(join(root, "node_modules/@handlewithcare/react-prosemirror/package.json"));
      const view = reactPm.peerDependencies["prosemirror-view"];
      const block = addArgs("recipes")[0].slice("@editor/".length);
      const Block = { "notion-page": "NotionPage", "linear-issue": "LinearIssue", "slack-composer": "SlackComposer" }[block];
      if (!Block) throw new Error(`registry: no page for the Recipes page's block ${block}`);
      // The Installation page's page, and beside it the Message Composer page's box and the block.
      const pageEditor = sample("installation", "## Components", "app/page.tsx").replace("export default function Page", "function PageEditorPage");
      const messageBox = `<Editor.Root extensions={messageBox}>\n        <MessageComposer${onSend}>\n          <MessageComposer.Content />\n          <MessageComposer.Footer>\n            <MessageComposer.End>\n              <MessageComposer.Send />\n            </MessageComposer.End>\n          </MessageComposer.Footer>\n        </MessageComposer>\n      </Editor.Root>`;
      const appSource = (clientOnly) =>
        `${clientOnly ? '"use client";\n\n' : ""}import { composer } from "@editor-components/composer";\nimport { Editor } from "@editor-components/react";\nimport { message, MessageComposer } from "@/components/message-composer";\nimport { ${Block} } from "@/components/${block}";\n${pageEditor}\nconst messageBox = [composer(), message()];\n\nexport default function App() {\n  return (\n    <main>\n      <PageEditorPage />\n      ${messageBox}\n      <div className="flex h-dvh">\n        <${Block}${block.endsWith("composer") ? onSend : ""} />\n      </div>\n    </main>\n  );\n}\n\nexport { App };\n`;
      // The Editor item as its page has it: basicSetup() and a first document.
      const editorSource = `import { basicSetup } from "@editor-components/basic";\nimport { Editor } from "@/components/editor";\n\nconst extensions = [basicSetup()];\n\nexport default function App() {\n  return (\n    <main className="mx-auto max-w-2xl p-12">\n      <Editor extensions={extensions} defaultContent="<p>Hello</p>" />\n    </main>\n  );\n}\n\nexport { App };\n`;
      const paritySource = `import { NotionPage } from "@/components/notion-page";\n${pageEditor}\nexport default function App() {\n  return (\n    <main>\n      <PageEditorPage />\n      <div className="flex h-dvh">\n        <NotionPage />\n      </div>\n    </main>\n  );\n}\n\nexport { App };\n`;
      await settled(
        REGISTRY_APPS.map(({ pm, template }) =>
          slot(
            timed(`registry ${template}-${pm}`, async () => {
              const name = `${template}-${pm}`;
              const dir = await initApp(name, template, pm);
              const shadcn = async (items) => {
                await run(shadcnBin, ["add", ...items, "--yes", "--overwrite"], dir, pm);
                await oneView(dir, pm);
              };
              // The pages' items in one `add`, which installs their packages once.
              await shadcn(["installation", "message-composer", "link-popover", "recipes"].flatMap(addArgs));
              write(join(dir, template === "next" ? "app/page.tsx" : "src/App.tsx"), appSource(template === "next"));
              // The Editor item on a route of its own, for the server's HTML.
              const serverRender = template === "next" && pm === "npm";
              if (serverRender) {
                await shadcn(addArgs("editor"));
                write(join(dir, "app/editor/page.tsx"), `"use client";\n\n${editorSource}`);
              }
              const built = async () => {
                await runScript(dir, pm, "build");
                // Next.js's build type-checks only what its routes import.
                if (template === "next") await run("npx", ["tsc", "--noEmit"], dir);
                layered(dir);
              };
              await built();
              if (pm === "npm") await stylesApplied(dir, name, template);
              if (serverRender) await serverRendered(dir, name);
              if (template === "vite" && pm === "npm") {
                await shadcn(all);
                await built();
                // the looks in the stock app: the page editor and the Notion block, which every item brought
                const app = join(dir, "src/App.tsx");
                write(app, paritySource);
                await runScript(dir, pm, "build");
                await parity(dir, name);
                write(app, editorSource);
                await runScript(dir, pm, "build");
                await editorInUse(dir, name);
                write(app, appSource(false));
              }
              const saved = json(join(dir, "package.json")).dependencies;
              // npm saves the registry's exact version as a caret range; pnpm and Bun keep it.
              for (const [dep, expected] of [
                ["prosemirror-view", view],
                [reactPm.name, reactPm.version],
              ])
                if (saved[dep] !== (pm === "npm" ? `^${expected}` : expected))
                  throw new Error(`${name}: package.json has ${dep} ${saved[dep]}, not ${expected}`);
              if (template === "vite") {
                // Then afresh, from package.json alone, as a clone or CI installs it: no lockfile to hold a version.
                console.log(`\n${name}: installing afresh, without the lockfile`);
                for (const file of ["node_modules", "dist", ...LOCKFILES]) rmSync(join(dir, file), { recursive: true, force: true });
                await install(dir, pm);
                await runScript(dir, pm, "build");
                layered(dir);
              }
              // Six apps' node_modules at once would fill the disk; each goes once it has built.
              tidy(dir);
              planned.done(`registry ${name}`);
            }),
          ),
        ),
      );
    },

    // Recipes: each app recreation alone, in an app of its own
    async recipes() {
      const blocks = json(join(registry, "registry.json"))
        .items.filter((item) => item.files.some((file) => file.path.startsWith("registry/blocks/")))
        .map((item) => item.name);
      const unlisted = blocks.filter((block) => !(block in RECIPES)).concat(Object.keys(RECIPES).filter((block) => !blocks.includes(block)));
      if (unlisted.length) throw new Error(`recipes: RECIPES and the registry's blocks differ on ${unlisted.join(", ")}`);
      // Each recipe's fresh app is this one, installed once, before any item is added.
      const base = shadcnApp("recipe-app", "export default function Page() {\n  return null;\n}\n");
      await slot(timed("recipe app", () => install(base)));
      await settled([
        slot(timed("one item after another", () => oneAfterAnother(base).then(() => planned.done("one item after another")))),
        ...Object.entries(RECIPES).map(([block, recipePage]) =>
          slot(
            timed(`recipe ${block}`, async () => {
              const dir = join(work, `recipe-${block}`);
              await clone(base, dir);
              write(join(dir, "src/page.tsx"), recipePage);
              await run(shadcnBin, ["add", `@editor/${block}`, "--yes"], dir);
              await build(dir);
              layered(dir);
              tidy(dir);
              planned.done(`recipe ${block}`);
            }),
          ),
        ),
      ]);
      tidy(base);
    },
  };
  if (only && !(only in checks)) throw new Error(`--only: no check ${only}; one of ${Object.keys(checks).join(", ")}`);
  // The registry's and the recipes' apps each take a slot of their own; the other checks are an app each.
  const ownSlots = new Set(["registry", "recipes"]);
  // The registry's apps first, as the Vite app with npm takes longest, then the recipes'.
  const first = ["registry", "recipes"];
  const rank = (name) => (first.includes(name) ? first.indexOf(name) : first.length);
  const selected = Object.entries(checks)
    .filter(([name]) => !only || only === name)
    .sort(([a], [b]) => rank(a) - rank(b));
  // Every app this run builds, each marked as it builds: a run that builds fewer fails, naming them.
  const planned = plan(
    "check-install",
    selected.flatMap(([name]) =>
      name === "registry"
        ? REGISTRY_APPS.map(({ pm, template }) => `registry ${template}-${pm}`)
        : name === "recipes"
          ? ["one item after another", ...Object.keys(RECIPES).map((block) => `recipe ${block}`)]
          : [name],
    ),
  );
  await settled(
    selected.map(([name, check]) =>
      ownSlots.has(name)
        ? check()
        : slot(
            timed(name, async () => {
              await check();
              planned.done(name);
            }),
          ),
    ),
  );
  planned.finish();
  took.sort((a, b) => b.minutes - a.minutes);
  console.log(`\nEach app, ${jobs} at a time:\n${took.map(({ name, minutes }) => `  ${name.padEnd(28)} ${minutes.toFixed(1)} min`).join("\n")}`);
  if (quick) console.log(`\nThe Components app installs ${version} with npm and type-checks.`);
  else console.log(`\nThe documented quickstarts install from a registry of ${version}, type-check and build, with ${PACKAGE_MANAGERS.join(", ")}.`);
} finally {
  await server?.close();
  if (keep || quick) console.log(`Left in ${work}`);
  else rmSync(work, { recursive: true, force: true });
}

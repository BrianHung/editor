// Installs the documented quickstarts into a fresh Vite app from the packages' tarballs, as npm would
// publish them, then type-checks and builds it; fails on any error. Run after `npm run build:packages`.
// - Headless: the Installation page's "Headless parts" sample, with the packages it names.
// - Components: the page editor as its Manual tab adds it: every registry item it needs, copied where
//   shadcn puts them, the packages the registry pins, and the Installation page's CSS and page.
// The @editor-components packages come from the tarballs (npm `overrides`); everything else from npm.
// `--keep` leaves the app in place and prints where.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { publicPackages, publishedManifest, root } from "./manifest.mjs";

const keep = process.argv.includes("--keep");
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

const work = mkdtempSync(join(tmpdir(), "editor-install-"));
try {
  // The tarballs, each with the manifest it is published with.
  const tarballs = {};
  const packs = join(work, "packs");
  for (const { dir, manifest } of publicPackages()) {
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

  function app(name, dependencies, files) {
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
          overrides: tarballs,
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
          paths: { "@/*": ["./src/*"] },
        },
        include: ["src"],
      }),
    );
    write(join(dir, "index.html"), '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n');
    for (const [file, text] of Object.entries(files)) write(join(dir, file), text);
    console.log(`\n${name}: installing`);
    run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], dir);
    console.log(`${name}: type-checking and building`);
    run("npx", ["tsc", "-p", "."], dir);
    run("npx", ["vite", "build", "--logLevel", "error"], dir);
  }

  // Headless parts
  const headless = Object.fromEntries(installArgs("installation", "## Headless parts").map(spec));
  app("headless", headless, {
    "vite.config.ts":
      'import react from "@vitejs/plugin-react";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [react()] });\n',
    "src/page.tsx": sample("installation", "## Headless parts", "app/page.tsx"),
    "src/main.tsx":
      'import { createRoot } from "react-dom/client";\nimport Page from "./page";\n\ncreateRoot(document.getElementById("root")!).render(<Page />);\n',
  });

  // Components: the page editor and every item it needs, as `shadcn add` would lay them out
  const items = new Map(json(join(registry, "registry.json")).items.map((item) => [item.name, item]));
  const needed = new Set();
  const visit = (name) => {
    if (name === "utils" || needed.has(name)) return;
    if (!items.has(name)) throw new Error(`no registry item ${name}`);
    needed.add(name);
    for (const dep of items.get(name).registryDependencies ?? []) visit(dep.replace(/^.*\/r\//, "").replace(/\.json$/, ""));
  };
  visit("page-editor");
  const components = {};
  const dependencies = { clsx: "^2.1.1", "tailwind-merge": "^3.0.0", tailwindcss: "^4.0.0", "@tailwindcss/vite": "^4.0.0" };
  for (const name of needed) {
    const item = json(join(registry, `${name}.json`));
    for (const dep of item.dependencies ?? []) Object.assign(dependencies, Object.fromEntries([spec(dep)]));
    for (const file of item.files) {
      const folder = file.type === "registry:ui" ? "src/components/ui" : "src/components";
      components[`${folder}/${file.path.split("/").at(-1)}`] = file.content;
    }
  }
  app("components", dependencies, {
    ...components,
    "vite.config.ts":
      'import tailwindcss from "@tailwindcss/vite";\nimport react from "@vitejs/plugin-react";\nimport { fileURLToPath } from "node:url";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({\n  plugins: [react(), tailwindcss()],\n  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },\n});\n',
    "src/lib/utils.ts":
      'import { type ClassValue, clsx } from "clsx";\nimport { twMerge } from "tailwind-merge";\n\nexport function cn(...inputs: ClassValue[]) {\n  return twMerge(clsx(inputs));\n}\n',
    "src/globals.css": `@import "tailwindcss";\n${sample("installation", "## Components", "app/globals.css")}`,
    "src/page.tsx": sample("installation", "## Components", "app/page.tsx"),
    "src/main.tsx":
      'import { createRoot } from "react-dom/client";\nimport "./globals.css";\nimport Page from "./page";\n\ncreateRoot(document.getElementById("root")!).render(<Page />);\n',
  });
  console.log("\nThe documented quickstarts install, type-check and build.");
} finally {
  if (keep) console.log(`Left in ${work}`);
  else rmSync(work, { recursive: true, force: true });
}

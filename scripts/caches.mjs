// Where downloads are cached: the package managers' stores, and Playwright's browsers. They default to
// the user's home, which on a small system disk fills it; `EDITOR_CACHE_DIR`, or else a `caches`
// folder beside this checkout when there is one, keeps them on the disk the checkout is on.
// Each variable already set (npm_config_cache…) is left as it is. pnpm reads no variable for its
// store: scripts/check-install.mjs gives each pnpm app `PNPM_STORE_DIR`.
//
// Playwright's browsers move only when asked, by `EDITOR_BROWSERS_DIR` (or PLAYWRIGHT_BROWSERS_PATH):
// on macOS, Chromium's headless shell run from an external APFS volume stalled, its renderer idle,
// on the demo's larger pages (the page editor, the Gallery), where the same binary from the home
// folder loads them at once.
//
// `node scripts/caches.mjs <command…>` runs a command with them; `cacheEnv()` is the environment.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The cache folder, or null to leave every tool its default. */
export function cacheDir(env = process.env) {
  if (env.EDITOR_CACHE_DIR) return env.EDITOR_CACHE_DIR;
  const beside = join(dirname(root), "caches");
  return existsSync(beside) ? beside : null;
}

/** `env` with each cache pointed into the cache folder, where it isn't set already. */
export function cacheEnv(env = process.env) {
  const next = { ...env };
  if (env.EDITOR_BROWSERS_DIR && !env.PLAYWRIGHT_BROWSERS_PATH) next.PLAYWRIGHT_BROWSERS_PATH = env.EDITOR_BROWSERS_DIR;
  const dir = cacheDir(env);
  if (!dir) return next;
  const paths = {
    npm_config_cache: "npm",
    PNPM_STORE_DIR: "pnpm",
    BUN_INSTALL_CACHE_DIR: "bun",
  };
  for (const [name, folder] of Object.entries(paths)) {
    if (next[name]) continue;
    next[name] = join(dir, folder);
    mkdirSync(next[name], { recursive: true });
  }
  return next;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (!command) throw new Error("usage: node scripts/caches.mjs <command…>");
  const child = spawn(command, args, { stdio: "inherit", env: cacheEnv(), shell: process.platform === "win32" });
  child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
}

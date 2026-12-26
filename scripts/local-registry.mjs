// A local npm registry for the install checks: this release's packages from their tarballs, as
// `npm publish` would serve them, and every other package from npm's registry through it. An app
// pointed at it (`npm_config_registry`) installs `@editor-components/*@<this version>` by the same
// resolution it will use once the version is on npm: no `file:` overrides, no rewritten registry.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "node:http";
import semver from "semver";

const UPSTREAM = "https://registry.npmjs.org";

/** A packument's path, `/@scope/name` or `/@scope%2fname`, as a package name; null for anything else. */
const packageOf = (path) => {
  const name = decodeURIComponent(path.slice(1));
  return /^(@[^/]+\/)?[^/@]+$/.test(name) ? name : null;
};

/**
 * Serves `packages` (each `{ manifest, tarball }`: the manifest as published, and the path of its
 * tarball) on 127.0.0.1, and proxies the rest to npm. `files` serves JSON under a prefix too, each
 * `prefix: (rest) => body or null`: the shadcn registry, at `/r/`. With `cache`, a folder, what npm
 * answers is kept there and served again: every app of a run asks for the same few hundred
 * packages, with each package manager, and npm's answer doesn't change within a run (a folder
 * kept between runs would serve yesterday's versions). Resolves to its `url` and `close`.
 */
export async function startRegistry(packages, { files = {}, cache = null } = {}) {
  if (cache) mkdirSync(cache, { recursive: true });
  /** npm's answer to `path` asked for as `accept`, from the cache or fetched (and kept when it is a 200). */
  async function upstream(path, accept) {
    const file = cache && join(cache, createHash("sha1").update(`${accept}\n${path}`).digest("hex"));
    if (file && existsSync(file)) return { ...JSON.parse(readFileSync(`${file}.json`, "utf8")), body: readFileSync(file) };
    const response = await fetch(UPSTREAM + path, { headers: { accept } });
    const answer = { status: response.status, type: response.headers.get("content-type"), body: Buffer.from(await response.arrayBuffer()) };
    if (file && answer.status === 200) {
      writeFileSync(`${file}.json`, JSON.stringify({ status: answer.status, type: answer.type }));
      writeFileSync(file, answer.body);
    }
    return answer;
  }
  const ours = new Map();
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");
    try {
      for (const [prefix, read] of Object.entries(files))
        if (pathname.startsWith(prefix)) {
          const body = read(pathname.slice(prefix.length));
          if (body === null) {
            res.statusCode = 404;
            return res.end();
          }
          res.setHeader("content-type", "application/json");
          return res.end(body);
        }
      const tarball = /^\/(.+)\/-\/[^/]+\.tgz$/.exec(pathname);
      const name = tarball ? decodeURIComponent(tarball[1]) : packageOf(pathname);
      const pkg = name && ours.get(name);
      if (pkg) {
        res.setHeader("cache-control", "no-cache");
        if (tarball) {
          res.setHeader("content-type", "application/octet-stream");
          return res.end(pkg.bytes);
        }
        res.setHeader("content-type", "application/json");
        return res.end(JSON.stringify(packument(pkg)));
      }
      const { status, type, body } = await upstream(req.url, req.headers.accept ?? "*/*");
      res.statusCode = status;
      if (type) res.setHeader("content-type", type);
      res.end(body);
    } catch (error) {
      res.statusCode = 502;
      res.end(String(error));
    }
  });
  // A client reusing an idle connection the moment the server drops it reads ECONNRESET (shadcn's
  // fetch did, in CI); holding idle connections longer than any client does lets the client close first.
  server.keepAliveTimeout = 60_000;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const published = new Date().toISOString();
  for (const { manifest, tarball } of packages) {
    const bytes = readFileSync(tarball);
    ours.set(manifest.name, {
      manifest,
      bytes,
      published,
      shasum: createHash("sha1").update(bytes).digest("hex"),
      integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
    });
  }
  function packument({ manifest, shasum, integrity, published: time }) {
    const { name, version } = manifest;
    const file = `${name.split("/").at(-1)}-${version}.tgz`;
    return {
      name,
      // `latest`, and a prerelease's tag (`alpha`), as `changeset publish` tags it.
      "dist-tags": { latest: version, ...Object.fromEntries((semver.prerelease(version)?.slice(0, 1) ?? []).map((tag) => [tag, version])) },
      versions: { [version]: { ...manifest, _id: `${name}@${version}`, dist: { tarball: `${url}/${name}/-/${file}`, shasum, integrity } } },
      time: { created: time, modified: time, [version]: time },
    };
  }
  // Package managers keep connections alive, which would hold `close` open.
  const close = () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  return { url, close };
}

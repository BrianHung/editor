# apps/site

The docs site at editor-components.brianhung.me; README.md has how it is built, run and deployed.

- The demos, the registry, the gallery and its looks are `apps/demo`'s. Change them there, never by
  copying them here; the site imports them (`next.config.ts`'s `alias`, `tsconfig.json`'s `paths`).
- The pages are `content/` (MDX, and `meta.json` for the sidebar). Props and options
  tables are generated from the types' doc comments (`scripts/props.ts`, listed there); edit the doc
  comment, never the table. Other tables are `src/docs/api.ts`. A Manual tab's install list comes from
  the registry (`<RegistryInstall items="…" />`).
- Every ```ts and ```tsx sample type-checks against the real exports (`npm test -w site`,
  `scripts/check-samples.ts`): import what a sample uses; a sample without imports may use the page's
  earlier imports and the reader's names in `scripts/samples.d.ts`.
- The chrome is `@brianhung/docs-ui` (BrianHung/docs), a private GitHub package. A change to the
  chrome is made there and published as a new version, then raised here.
- `src/app/(docs)/docs/`, `src/app/(docs)/examples/*/` and `public/` are generated
  (`scripts/routes.ts`, `scripts/assets.ts`); don't edit or commit them.
- Check a change with `npm run typecheck -w site`, `npm run build -w site` and
  `npm run test:e2e -w site` (port 5279), and look at it in a browser in light and dark.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

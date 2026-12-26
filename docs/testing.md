# Testing

Two gates, one command each.

| | `npm run verify` (landing) | `npm run verify:release` (release, nightly) |
| --- | --- | --- |
| When | before every merge | before a release or publish, and nightly once CI runs it |
| Lint and repo checks | `npm run check`, `check:registry` | the same |
| Types | `typecheck:fast`: the packages as one program, then the demo, repo tests and React 18, incremental | `typecheck`: every workspace alone, the docs site's too |
| Unit tests | every workspace, the docs site's redirects and sample type-checks too, three at a time, each fuzz property at 50 seeds | every workspace, fuzz at 1000 seeds |
| Build | the packages, and the docs site, which prerenders every page (about 40 seconds, beside lint) | the packages, the demo and the docs site |
| Package checks | `check:exports`, `check:pack` | the same |
| Install | `check:install --quick`: the Components app with npm from the local registry, type-checked | `check:install`: headless, third party, components, `shadcn init` apps (Vite and Next.js) with npm, pnpm and Bun adding every item, every recipe |
| End to end | the tests tagged `@landing`, Chromium | every test, Chromium, WebKit and Firefox, the measured parity tests among them |

`scripts/verify.mjs` runs either: two lanes at a time, cheapest and likeliest to fail first, stopping
at the first failure and printing what each step took. Package caches go to
`EDITOR_CACHE_DIR`, or a `caches` folder beside the checkout when there is one, and Playwright's
browsers to `EDITOR_BROWSERS_DIR` when it is set (`scripts/caches.mjs`).

## Tests that hold under load

The gates run beside other work (a build in the next lane, another checkout's tests), where a test
of a second can take ten. So no unit test is held to a time. Every workspace's Vitest starts from
`vitest.shared.ts`, whose 60-second limit only catches a hang; a fuzz or property test runs a fixed
number of seeds with no limit at all (`test/fuzz/kit.ts`, `{ timeout: 0 }`); a test of how much work
something does counts it (redraws, paragraphs written), never the milliseconds; and a test that
waits for something to load waits for it, not for a number of ticks.

## What an end-to-end test is for

An end-to-end test protects a journey a person takes that a unit test can't reach: the browser's own
input, focus, layout, clipboard and pointer, through the demo's real composition. A rule that a
command or a plugin decides belongs in that package's unit tests, where it runs in milliseconds.
One journey, several steps, beats a test per step; a fix gets a step in the journey it broke (or a
unit test), not a test of its own.

The landing gate's journeys, one test each (`{ tag: "@landing" }`):

| Journey | Test |
| --- | --- |
| Typing and marks | editing: Markdown as you type, in a real browser |
| Undo and redo | editing: one-shot Markdown converts and undoes cleanly |
| Lists and indentation | editing: typing a list: start, nest, step out, outdent |
| To-dos | editing: to-dos continue, end and tick |
| Bubble toolbar | editing: the toolbar floats over the selection and toggles bold |
| Turn into | editing: Turn into from a bulleted item makes a top heading |
| `/` menu | editing: `/` opens an announced, filterable block menu |
| `@` mention, Enter sends | editing: `@` in a message box mentions someone, then Enter sends |
| Composer's ⌘Enter | composer-keys: Linear comment, the send key sends |
| Paste HTML | clipboard: an online document pastes with its formatting |
| Paste plain Markdown, copy | markdown: Markdown in and out of the page |
| Block handle drag | block-handle: a block dropped at either end goes first or last |
| Block selection | block-selection: selected blocks move and delete together |
| Link | link: ⌘K links, edits and removes links with a card |
| Table | table: the row bar adds rows in one undo step |
| Media insert and resize | media: an empty image takes a link, then alt text (and a drag of its side) |
| Find | find: ⌘F finds, steps, replaces and returns focus |
| Comment thread | notion: a sent comment keeps its thread in the margin |
| Toggle | notion: `> ` makes a toggle; its arrow folds |
| Modes and suggestions | modes: view, comment and suggest behave |
| Inline math | math: $x$ is inline math; prices and code stay text |
| Code block | code: the language combobox filters, picks and returns focus |
| Collaboration | collaboration: Yjs, peers' carets, names and selections show |
| The four guides | guides: page, channel box, issue and prompt box guides |
| Every page loads | pages: every page loads with no error (one test, six tabs at a time) |
| RTL | rtl: the block handle and slash menu sit on the right |
| Translated phrases | phrases: a German phrases record translates a page editor |

One measured parity check per look, so a change to a token, a look's CSS or a shared utility that
moves a look fails at landing rather than at release:

| Look | Test |
| --- | --- |
| Default | content-tokens: content.css's new tokens default to what it drew before |
| Notion | table: a row grip selects and rings the row's cells |
| Linear | linear: issue, as measured: body text, lists and quotes |
| Slack | slack: message box: menus open 17px left of the trigger |
| ChatGPT | composer-parity: chat box: one-line code takes its own row |
| Claude | claude: prompt box: a long menu fades 28px at each end |


Everything else runs in the release tier. To add a journey to the landing gate, tag its test and
keep the gate near 40 tests and five minutes.

## Tests removed

Each removed test and what covers it now.

| Removed | Covered by |
| --- | --- |
| pages: one test per page (65) | pages: every page loads with no error, the same checks in one test |
| composer: every test in dark (10) | the same tests in light; dark changes colors, not where the box and its buttons sit |
| composer-keys: Enter in a list, for ChatGPT, Claude, Linear comment, Owned view, Own schema; `- is text` for Notion comment (6) | composer-keys: Slack's Enter in a list; packages/composer/test/composer.test.ts |
| composer-keys: Enter while an IME composes, for every host but Slack (6) | composer-keys: Slack's; packages/composer/test/ime-enter.test.ts, packages/core/test/composing-key.test.ts |
| editing: clicking Turn into right after hovering keeps it open | block-menu: clicking Turn into opens it and keeps it open |
| notion: scripted text, Enter and edit bursts don't throw | editing: a storm of scripted edits keeps the page and history; test/fuzz/page.fuzz.test.ts |
| notion: an empty line asks for `/` | packages/extensions/test/extensions.test.ts: placeholder |
| notion: an empty item's line says what it is: List, To-do, Toggle | packages/extensions/test/extensions.test.ts: placeholder, by block |
| notion: `@` lists people; a mention is one unit | inline: a mention is one character to the cursor; editing: `@` in a message box |
| notion: Comment or ⌘⇧M marks the selection with a comment | page-defaults: Comment opens a focused composer; ⌘⇧M comments on the selection or the block |
| notion: the block menu has Move to and Suggest edits | block-menu: Move to filters places and moves the block; modes: Suggest edits in the block menu toggles suggesting |
| page-defaults: `:` and letters offer emoji | inline: `:` suggests emoji in a grid |
| page-defaults: Enter in a quote leaves after it | notion: a quote is one block for Shift+Enter and Enter; packages/extensions/test/blockquote.test.ts |
| page-defaults: a / search on text offers Turn into | autocomplete-menus: page / menu on text: best insert, best Turn into, rest |
| linear: one Backspace deletes a mention | inline: a mention is one character to the cursor; packages/mentions/test/commands.test.ts |
| rebind: blockHandle.openMenu, math.insertInline, color.toggleHighlight, bubbleMenu.focus (4) | rebind: linkPopover.edit; each package's keys test (block-handle, math, extensions, toolbar) |
| math: $$ and Space on an empty line make a block equation | math: $$ and Enter, whose first half types `$$ ` |
| block-selection: an IME starting before keydown types after the blocks | block-selection: an IME over selected blocks types after them; packages/block-selection/test/block-selection.test.ts |

## Known product bugs

Bugs seen but not yet understood, with what was tried, so the next person starts from there.

- **WebKit: a `/` pick of Block equation leaves the page for `about:blank`** (bug bash 3, #2). On the
  docs home (`/`) and `/gallery/`, the bash's deep journey in WebKit 2405 (`ONLY=j1,j2,j3,j4 node
  deep.mjs out.json https://editor-components.brianhung.me/`, scripts in the bash's folder) types,
  picks Callout from `/` by keys, then `/h2`, `/bul`, `/quote`, `/code`, `/todo` with Enter (each
  followed by Enter, Backspace, Tab, Shift+Tab, ⌘Z, ⇧⌘Z), then clicks the fourth `/` option, Block
  equation (on its "New" badge). The page fires `beforeunload` and `pagehide` and the main frame
  goes to `about:blank`: 6 of 6 full runs. It never happened from a cold page (load, `/`, click Block
  equation) in WebKit, nor in Chromium. Instrumented (init script): no exception, unhandled
  rejection, `navigate` event (the Navigation API is there), `submit`, form, anchor, `window.open`,
  `document.open`/`write`, `execCommand`, `location.assign`/`replace` or history call precedes it,
  and Playwright reports no crash: the navigation is the browser's own, not the page's script. Next
  steps: reproduce against the local demo (`npm run dev`) to bisect the journey's steps, and try
  Safari itself.

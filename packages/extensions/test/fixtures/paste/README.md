# Paste fixtures

Clipboard contents as other apps write them, pasted by `test/clipboard.test.ts`. Each `<name>.html` is
the `text/html` a copy put on the clipboard; a `<name>.txt` beside it is the `text/plain`, and a
`<name>.notion-blocks.json` is Notion's own `text/_notion-blocks-v3-production`. `<name>.doc.json` is
the document the paste gives, written by the test (`vitest -u` rewrites it); read its diff when a
change to paste moves it.

## Captured for this repository

Copied in Chrome on macOS in December 2026 and read off the clipboard. These are ours (MIT, as the
repository is).

| File | Copied from | Notes |
| --- | --- | --- |
| `google-docs/document.html`, `.txt` | A Google Doc of every kind of content: headings, marks, colors, nested lists, to-dos, a table with merged cells, code, a quote, an image, a divider | The image's data is replaced by a 1×1 PNG. Google's own clipboard types are not kept. |
| `notion/blocks.*` | Notion, the same content pasted into a page and copied back | Block, space and user ids are replaced by made-up ones; creation and edit times removed. |
| `notion/page.*` | Notion, a page with to-dos, a toggle, a callout, code, a table, a red block, a yellow-background block and a highlighted word | As above. |
| `github/readme.html`, `.txt` | GitHub, this repository's README as rendered | Dark mode, so every element carries dark inline colors. |
| `web/chrome-page.html`, `.txt` | A plain web page with the same content as the Google Doc | Chrome writes each element's computed styles inline. |

## From MIT-licensed test suites

Taken as they are, at the commit given.

| File | Repository, commit, path | Licence |
| --- | --- | --- |
| `word/mac-numbered-and-outline-lists.html` | [facebook/lexical](https://github.com/facebook/lexical) `0d82847`, `dev-examples/dom-import/src/fixtures/word.html` | MIT, © Meta Platforms, Inc. and affiliates |
| `google-docs/checklist-nested.html` | facebook/lexical `0d82847`, `packages/lexical/src/__tests__/unit/HTMLCopyAndPaste.test.ts` ("google doc checklist") | MIT, © Meta Platforms, Inc. and affiliates |
| `google-docs/table.html` | facebook/lexical `0d82847`, `packages/lexical-playground/__tests__/e2e/CopyAndPaste/html/TablesHTMLCopyAndPaste.spec.mjs` | MIT, © Meta Platforms, Inc. and affiliates |
| `google-docs/sub-superscript.html` | facebook/lexical `0d82847`, `packages/lexical/src/__tests__/unit/CodeBlock.test.ts` ("Subscript and Superscript") | MIT, © Meta Platforms, Inc. and affiliates |
| `github/task-list.html` | facebook/lexical `0d82847`, `packages/lexical/src/__tests__/unit/HTMLCopyAndPaste.test.ts` ("github checklist") | MIT, © Meta Platforms, Inc. and affiliates |
| `word/windows-nested-list.html` | [alphagov/paste-html-to-govspeak](https://github.com/alphagov/paste-html-to-govspeak) `6f1fcf5`, `test/__fixtures__/ms-word-2016-nested-list.html` | MIT, © Crown Copyright (Government Digital Service) |
| `word/mac-guide.html` | [portabletext/editor](https://github.com/portabletext/editor) `b2588dd`, `packages/html/src/tests/html-to-portable-text/app-sdk-quickstart-guide.word.html` | MIT, © Sanity.io |
| `word/online-guide.html` | portabletext/editor `b2588dd`, `packages/html/src/tests/html-to-portable-text/app-sdk-quickstart-guide.word-online.html` | MIT, © Sanity.io |
| `google-docs/lists-nested.html` | portabletext/editor `b2588dd`, `packages/html/src/tests/snapshot-tests/gdocsLists/input.html` | MIT, © Sanity.io |
| `word/symbol-bullets.html` | [udecode/plate](https://github.com/udecode/plate) `71f1dcd`, `packages/docx/src/lib/docx-cleaner/__tests__/input/nested-lists.html` | MIT, © Ziad Beyens, Dylan Schiemann, Joe Anderson, Felix Feng |
| `google-docs/email-draft.html` | [dewierwan/pasteinto](https://github.com/dewierwan/pasteinto) `584cc42`, `tests/fixtures/gdocs/email-draft.html` | MIT, © 2025 Dewi Erwan |
| `notion/small-page.html` | dewierwan/pasteinto `584cc42`, `tests/fixtures/notion/page.html` | MIT, © 2025 Dewi Erwan |

Suites under other licences (GPL, MPL, BSD) were read for what apps write but not copied. There is no
Apple Pages or Notes capture yet, and no Word fixture we copied ourselves.

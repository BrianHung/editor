Installation
The packages are in prerelease (1.0.0-alpha); the API can change between alphas.

npm i @editor-components/react @editor-components/core @editor-components/extensions @editor-components/code-block
Usage
"use client";

import { defineBasicExtension } from "@editor-components/extensions";
import { Editor } from "@editor-components/react";
import "@editor-components/react/tokens.css";
import "@editor-components/react/content.css";

const extension = defineBasicExtension();

export default function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hello</p>" onDocChange={(doc) => console.log(doc.toJSON())}>
      <Editor.Content />
    </Editor.Root>
  );
}
The state and view are ProseMirror's own, and commands are ProseMirror commands. For menus, toolbars and styling, see @editor-components/react.

Packages
Package	Description
@editor-components/react	React parts and hooks, and the CSS
@editor-components/core	Extensions, union, resolve, createState, and helpers over a state or view
@editor-components/extensions	Nodes, marks, keys and input rules, one extension per feature
@editor-components/autocomplete	Completions from sources that answer now or later, with a headless list
@editor-components/block-handle	A handle beside the block under the pointer: drag it, or open its menu
@editor-components/block-ids	Stable block ids, unique through split, paste and duplicate
@editor-components/block-selection	Blocks selected as blocks, to delete, move, copy or turn into something else
@editor-components/code-block	Code blocks with a language, and a header with a language menu and Copy
@editor-components/code-highlights	Syntax highlighting for code blocks, re-tokenizing only the lines an edit changes
@editor-components/character-count	Characters and words in the document or the selection, and an optional limit
@editor-components/columns	Blocks side by side, with widths you drag
@editor-components/comments	Comment anchors that map through every change; storage is yours
@editor-components/embed	Videos, designs, maps and more in sandboxed frames, from a pasted link
@editor-components/emoji	:shortcode: conversion, completions and a picker
@editor-components/find	Find and replace, with case, whole-word and regular-expression options
@editor-components/link-popover	The link at the cursor: open, copy, edit or remove it; and a card that previews a link or mention
@editor-components/math	Inline and block equations, rendered with KaTeX
@editor-components/media	Images, videos and files, with captions, resizing, uploads and a reserved box; the layer embeds share
@editor-components/mentions	Inline mentions of people and pages
@editor-components/mermaid	Mermaid diagrams drawn from code blocks
@editor-components/page	A page layout, title and header, with the page's settings on the doc node
@editor-components/review	The changes between two documents, block by block, with accept and reject
@editor-components/table	Tables, on prosemirror-tables
@editor-components/toc	The page's headings as a table of contents
@editor-components/toolbar	Headless toolbars, and a toolbar over the selected text

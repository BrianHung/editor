import { defineCodeBlock } from "@editor-components/code-block";
import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { defineCodeBlockViews } from "@editor-components/code-block/react";
import { createState, resolveExtension, union } from "@editor-components/core";
import { defineBold } from "@editor-components/extensions/bold";
import { defineCode } from "@editor-components/extensions/code";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineHardBreak } from "@editor-components/extensions/hard-break";
import { defineItalic } from "@editor-components/extensions/italic";
import { defineLink } from "@editor-components/extensions/link";
import { defineList } from "@editor-components/extensions/list";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineText } from "@editor-components/extensions/text";
import { markdownOf } from "@editor-components/markdown";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionsMarkdown } from "@editor-components/mentions/markdown";
import { defineMentionViews } from "@editor-components/mentions/react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { copyOf } from "../src";
import { Message, useMessage } from "../src/react";

afterEach(cleanup);

/** A chat's message: the composer's nodes and marks, mentions and code blocks drawn by their views, and their Markdown. */
const extension = union(
  defineDoc(),
  defineText(),
  defineParagraph(),
  defineList(),
  defineCodeBlock(),
  defineCodeBlockViews(),
  defineHardBreak(),
  defineBold(),
  defineItalic(),
  defineCode(),
  defineLink(),
  defineMentions(),
  defineMentionViews(),
  defineExtensionsMarkdown(),
  defineCodeBlockMarkdown(),
  defineMentionsMarkdown(),
);

const REPLY = [
  "Rename the branch with `git branch -m new` and ask @Ada:",
  "",
  '<span data-node="mention" data-id="u1" data-kind="person" data-label="Ada Lovelace">@Ada Lovelace</span> knows **why**.',
  "",
  "1. Push it",
  "2. Delete the old one",
  "",
  "```sh",
  "git push origin -u new",
  "git push origin --delete old",
  "```",
  "",
].join("\n");

const show = (props: Parameters<typeof Message.Root>[0]) =>
  render(
    <Message.Root {...props}>
      <Message.Content />
    </Message.Root>,
  );

const content = (container: HTMLElement) => {
  const element = container.querySelector("[data-slot=editor-content]");
  if (!(element instanceof HTMLElement)) throw new Error("No message text");
  return element;
};

test("a document, its JSON and its Markdown draw the same message, with the composer's node views", () => {
  const doc = markdownOf(createState(extension)).parse(REPLY);
  cleanup();
  const fromMarkdownText = content(show({ extension, markdown: REPLY }).container).innerHTML;
  cleanup();
  const fromDoc = content(show({ extension, content: doc }).container).innerHTML;
  cleanup();
  const fromJSON = content(show({ extension, content: doc.toJSON() }).container).innerHTML;
  expect(fromDoc).toBe(fromMarkdownText);
  expect(fromJSON).toBe(fromMarkdownText);
  const element = content(document.body);
  // The mention is its chip, the code block has its header with Copy and no Wrap (the message can't edit).
  expect(element.querySelector("[data-node=mention] [data-slot=mention-label]")?.textContent).toBe("Ada Lovelace");
  expect(element.querySelector("pre [data-slot=code-copy]")).not.toBeNull();
  expect(element.querySelector("[data-slot=code-wrap]")).toBeNull();
  // Read, not edited: no textbox, nothing editable, not a stop for Tab, and translatable as a page is.
  expect(element.getAttribute("role")).toBeNull();
  expect(element.getAttribute("contenteditable")).toBe("false");
  expect(element.getAttribute("tabindex")).toBeNull();
  expect(element.getAttribute("translate")).toBe("yes");
});

/** A schema of the extension's: the same nodes and marks as the messages', if not their very schema. */
const docSchema = () => resolveExtension(extension).schema;

test("it renders on a server, Markdown and node views and all", () => {
  const html = renderToString(
    <Message.Root extension={extension} markdown={REPLY}>
      <Message.Content />
    </Message.Root>,
  );
  expect(html).toContain('data-slot="message"');
  expect(html).toContain("<code>git branch -m new</code>");
  expect(html).toContain('data-slot="code-copy"');
  expect(html).toContain("Ada Lovelace");
});

test("streaming: the block being written reads as it will, a caret follows the last character, and the end reads exactly", () => {
  const { container, rerender } = show({ extension, markdown: "Hello **wor", streaming: true });
  const root = container.querySelector("[data-slot=message]");
  expect(root?.hasAttribute("data-streaming")).toBe(true);
  expect(content(container).querySelector("p strong")?.textContent).toBe("wor");
  expect(content(container).querySelector("p:last-child [data-slot=message-caret], p:last-child > [data-slot=message-caret]")).not.toBeNull();
  const again = (markdown: string, streaming = true) =>
    rerender(
      <Message.Root extension={extension} markdown={markdown} streaming={streaming}>
        <Message.Content />
      </Message.Root>,
    );
  // A fence still open is code; a lone `-` after it waits.
  again("Hello **world**\n\n```js\nlet a = '**';\n");
  expect(content(container).querySelector("pre code")?.textContent).toBe("let a = '**';");
  expect(content(container).querySelector("pre [data-slot=message-caret]")).not.toBeNull();
  again("Hello **world**\n\n```js\nlet a = '**';\n```\n\n-");
  expect(content(container).querySelectorAll(":scope > *")).toHaveLength(2);
  again("Hello **world**\n\n```js\nlet a = '**';\n```\n\n- one\n- tw");
  expect(content(container).querySelector("ul li:last-child")?.textContent).toBe("tw");
  // Done: no caret, no data-streaming, and the text as fromMarkdown reads it.
  again("Hello **world**\n\n```js\nlet a = '**';\n```\n\n- one\n- two *", false);
  expect(root?.hasAttribute("data-streaming")).toBe(false);
  expect(content(container).querySelector("[data-slot=message-caret]")).toBeNull();
  expect(content(container).querySelector("ul li:last-child")?.textContent).toBe("two *");
});

test("streaming: blocks already written keep their elements as more comes", () => {
  const text = "First paragraph, done.\n\n```ts\nconst x = 1;\n```\n\nThe last paragraph, being written, word by word, until it ends.";
  const { container, rerender } = show({ extension, markdown: text.slice(0, 30), streaming: true });
  const first = content(container).firstElementChild;
  let code: Element | null = null;
  for (let at = 31; at <= text.length; at++) {
    act(() =>
      rerender(
        <Message.Root extension={extension} markdown={text.slice(0, at)} streaming>
          <Message.Content />
        </Message.Root>,
      ),
    );
    expect(content(container).firstElementChild).toBe(first);
    const now = content(container).querySelector("pre");
    if (at > text.indexOf("The last")) {
      code ??= now;
      expect(now).toBe(code);
    }
  }
  const last = content(container).lastElementChild;
  rerender(
    <Message.Root extension={extension} markdown={text} streaming={false}>
      <Message.Content />
    </Message.Root>,
  );
  expect(content(container).firstElementChild).toBe(first);
  expect(content(container).querySelector("pre")).toBe(code);
  expect(content(container).lastElementChild).toBe(last);
});

/** Selects from `start` at `startOffset` to `end` at `endOffset`, and copies it as the browser would. */
function copy(root: HTMLElement, start: Node, startOffset: number, end: Node, endOffset: number) {
  const range = document.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  const data = new Map<string, string>();
  fireEvent.copy(root, { clipboardData: { setData: (type: string, value: string) => data.set(type, value) } });
  return data;
}

const textIn = (element: Element | null | undefined) => {
  const walker = document.createTreeWalker(element ?? document.body, NodeFilter.SHOW_TEXT);
  const node = walker.nextNode();
  if (!node) throw new Error("No text");
  return node;
};

test("copy: inside one block its text (a code block's code exactly, not its header); across blocks Markdown, with the HTML", () => {
  const { container } = show({ extension, markdown: REPLY });
  const root = content(container);
  const code = root.querySelector("pre code");
  const lines = textIn(code);
  const all = copy(root, lines, 0, lines, lines.textContent?.length ?? 0);
  expect(all.get("text/plain")).toBe("git push origin -u new\ngit push origin --delete old");
  expect(all.get("text/html")).toMatch(/^<pre data-language="bash"><code>git push/);

  const word = textIn(root.querySelector("p strong"));
  expect(copy(root, word, 0, word, 2).get("text/plain")).toBe("wh");

  const across = copy(root, textIn(root.querySelector("p:nth-child(2)")), 0, textIn(root.querySelector("ol li:last-child p")), 6);
  // A mention reads as its text, not as the HTML its Markdown is.
  expect(across.get("text/plain")).toBe("@Ada Lovelace knows **why**.\n\n1. Push it\n2. Delete");
  expect(across.get("text/html")).toContain('data-node="mention"');
  expect(across.get("text/html")).toContain("<strong>why</strong>");
});

test("copy: a line break inside one block is a newline in the text, as getText reads it", () => {
  const { container } = show({ extension, markdown: "first  \nsecond" });
  const root = content(container);
  const paragraph = root.querySelector("p");
  const [first, second] = [textIn(paragraph), paragraph?.lastChild as Node];
  expect(copy(root, first, 0, second, 6).get("text/plain")).toBe("first\nsecond");
});

test("copy: without Markdown, blocks are their text a blank line apart, a divider nothing", () => {
  const { container } = show({ extension, markdown: "One\n\n---\n\nTwo" });
  const root = content(container);
  const range = document.createRange();
  range.setStart(textIn(root.querySelector("p")), 0);
  range.setEnd(textIn(root.querySelector("p:last-child")), 3);
  expect(copyOf(range, { root, schema: docSchema() })?.text).toBe("One\n\nTwo");
});

test("copy: a selection that leaves the message is the page's to copy", () => {
  const { container } = show({ extension, markdown: "One\n\nTwo" });
  const root = content(container);
  const range = document.createRange();
  range.setStart(textIn(root), 0);
  range.setEndAfter(container);
  expect(copyOf(range, { root, schema: docSchema() })).toBeNull();
});

test("a code block's Copy copies its code with no view", async () => {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  const { container } = show({ extension, markdown: "```\nfirst\nsecond\n```" });
  const button = container.querySelector("[data-slot=code-copy]");
  if (!(button instanceof HTMLElement)) throw new Error("No Copy");
  await act(async () => fireEvent.click(button));
  expect(writeText).toHaveBeenCalledWith("first\nsecond");
  expect(container.querySelector("[data-slot=code-copy]")?.hasAttribute("data-copied")).toBe(true);
});

test("streaming 5,000 tokens: React redraws only the block being written", () => {
  const block = (i: number) =>
    i % 3 === 0
      ? `Paragraph ${i} with **bold**, \`code\` and a [link](https://example.com/${i}).\n\n`
      : i % 3 === 1
        ? `- item ${i}\n- another, *emphasised*\n\n`
        : `\`\`\`ts\nconst x${i} = ${i};\nconsole.log(x${i});\n\`\`\`\n\n`;
  let reply = "";
  for (let i = 0; reply.length < 5000 * 4; i++) reply += block(i);
  reply = reply.slice(0, 5000 * 4);
  const shown = (markdown: string, streaming = true) => (
    <Message.Root extension={extension} markdown={markdown} streaming={streaming}>
      <Message.Content />
    </Message.Root>
  );
  const { container, rerender } = render(shown(""));
  const half = reply.length / 2;
  let written: Element[] = [];
  for (let at = 4; at <= reply.length; at += 4) {
    act(() => rerender(shown(reply.slice(0, at))));
    // The blocks finished by halfway, all but the one being written.
    if (at === half) written = [...content(container).children].slice(0, -1);
  }
  expect(written.length).toBeGreaterThan(150);
  // Each is still the element it was drawn as: nothing redrew it as the rest came.
  const kept = [...content(container).children].slice(0, written.length);
  expect(kept.filter((block, i) => block !== written[i])).toEqual([]);
  act(() => rerender(shown(reply, false)));
  expect(content(container).childElementCount).toBeGreaterThan(300);
}, 60_000);

/** The message as its extension's Markdown writes it, for a test to read. */
function Written({ into }: { into: { text: string } }) {
  const { doc, markdown } = useMessage();
  into.text = markdown?.serialize(doc) ?? "";
  return null;
}

test("useMessage gives the extension's Markdown, which writes the message back as it came", () => {
  const written = { text: "" };
  render(
    <Message.Root extension={extension} markdown={"One **two**\n\n- three\n"}>
      <Written into={written} />
    </Message.Root>,
  );
  expect(written.text).toBe("One **two**\n\n- three\n");
});

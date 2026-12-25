import { blockIds } from "@editor-components/block-ids";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { tableOfContents } from "@editor-components/table-of-contents";
import { useState } from "react";
import { PageOutline } from "@/components/ui/page-outline";
import { tableOfContentsBlock } from "@/components/ui/table-of-contents";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, blockIds({ types: tableOfContents.isHeading }), tableOfContents(), tableOfContentsBlock());

const section = (text: string) => `<p>${text}</p>`.repeat(3);

const content = `
  <p>On this page</p>
  <nav data-node="table-of-contents"></nav>
  <h1>Launch plan</h1>
  ${section("Click a heading above to go to it, or point at the lines on the right for the outline.")}
  <h2>Goals</h2>
  ${section("Edit a heading and both follow as you type.")}
  <h3>What we measure</h3>
  ${section("The outline lights the heading you are reading.")}
  <h2>Timeline</h2>
  ${section("Tab to the outline to open it from the keyboard.")}
  <h2>Risks</h2>
  ${section("Type / and choose Table of contents for another.")}
`;

export function TableOfContentsDemo() {
  // The box around the scrolling text, where the outline sits at the right edge.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <div ref={setBox} className="relative w-full max-w-2xl">
        <div className="h-96 overflow-y-auto pt-4 pr-16 pl-4">
          <Editor.Content aria-label="Table of contents demo" className="pb-64" />
        </div>
      </div>
      <PageOutline container={box} className="top-6" />
    </Editor.Root>
  );
}

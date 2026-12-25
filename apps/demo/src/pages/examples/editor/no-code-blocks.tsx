import { basicSetup } from "@editor-components/basic";
import { Editor } from "@/components/editor";

// Every feature but code blocks, and headings up to level 3.
const extensions = [basicSetup({ codeBlock: false, heading: { levels: 3 } })];

export function EditorWithoutCode() {
  return <Editor extensions={extensions} defaultContent="<p>Type / to see the blocks: no code block, three heading levels.</p>" />;
}

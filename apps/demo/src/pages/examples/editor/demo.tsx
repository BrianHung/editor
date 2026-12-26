import { basicSetup } from "@editor-components/basic";
import { Editor } from "@/components/editor";

const extensions = [basicSetup()];

export function EditorDemo() {
  return <Editor extensions={extensions} defaultContent="<h2>Hello</h2><p>Select text to format it, or type / for a block.</p>" />;
}

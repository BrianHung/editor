import { union } from "@editor-components/core";
import { placeholder } from "@editor-components/extensions/placeholder";
import { typography } from "@editor-components/extensions/typography";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { editorText } from "@/components/editor-text";

// Notion's groups are on by default; guillemets, multiplication and superscripts are asked for.
const extension = union(
  basicSetup(),
  editorText,
  typography({ rules: [...typography.defaultRules, "guillemets", "multiplication", "superscripts"] }),
  placeholder({ text: `Try "quotes", -- , ..., ->, !=, <<guillemets>>, 2x3 or m^2` }),
);

export function TypographyDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p></p>">
      <Editor.Content aria-label="Typography demo" className="min-h-24 w-full max-w-xl" />
    </Editor.Root>
  );
}

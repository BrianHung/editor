"use client";

import { CodeLanguages } from "@brianhung/docs-ui";
import { pierreLanguage } from "@editor-components/code-highlights/languages";
import { PaletteStyle } from "@/components/ui/color-palette";

/**
 * Code blocks load their language's lexer as editor-components' own code blocks do, and colored text
 * draws from the registry's palette; each look in the gallery sets its own over it.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <CodeLanguages value={pierreLanguage}>
      <PaletteStyle />
      {children}
    </CodeLanguages>
  );
}

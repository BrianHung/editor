"use client";

import { CodeLanguages } from "@brianhung/docs-ui";
import { pierreLanguage } from "@editor-components/code-highlights/languages";

/** Code blocks load their language's lexer as editor-components' own code blocks do. */
export function Providers({ children }: { children: React.ReactNode }) {
  return <CodeLanguages value={pierreLanguage}>{children}</CodeLanguages>;
}

// The languages a code block can be in, and the names people know them by.

/** A language a code block can be in: its id ('' for plain text) and the name shown for it. */
export interface CodeLanguage {
  id: string;
  label: string;
}

export const codeLanguages: readonly CodeLanguage[] = [
  { id: "", label: "Plain text" },
  { id: "bash", label: "Shell" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "csharp", label: "C#" },
  { id: "css", label: "CSS" },
  { id: "diff", label: "Diff" },
  { id: "go", label: "Go" },
  { id: "graphql", label: "GraphQL" },
  { id: "html", label: "HTML" },
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript" },
  { id: "json", label: "JSON" },
  { id: "jsx", label: "JSX" },
  { id: "kotlin", label: "Kotlin" },
  { id: "latex", label: "LaTeX" },
  { id: "markdown", label: "Markdown" },
  { id: "mermaid", label: "Mermaid" },
  { id: "php", label: "PHP" },
  { id: "python", label: "Python" },
  { id: "ruby", label: "Ruby" },
  { id: "rust", label: "Rust" },
  { id: "sql", label: "SQL" },
  { id: "swift", label: "Swift" },
  { id: "toml", label: "TOML" },
  { id: "tsx", label: "TSX" },
  { id: "typescript", label: "TypeScript" },
  { id: "xml", label: "XML" },
  { id: "yaml", label: "YAML" },
];

/** Short names people write after ``` (```ts, ```sh), and VS Code's mode names. */
const ALIASES = new Map<string, string>([
  ["ts", "typescript"],
  ["typescriptreact", "tsx"],
  ["js", "javascript"],
  ["javascriptreact", "jsx"],
  ["sh", "bash"],
  ["shell", "bash"],
  ["shellscript", "bash"],
  ["zsh", "bash"],
  ["py", "python"],
  ["rb", "ruby"],
  ["yml", "yaml"],
  ["md", "markdown"],
  ["c++", "cpp"],
  ["c#", "csharp"],
  ["cs", "csharp"],
  ["golang", "go"],
  ["rs", "rust"],
  ["kt", "kotlin"],
  ["tex", "latex"],
  ["plaintext", ""],
  ["text", ""],
  ["txt", ""],
]);

export const normalizeCodeLanguage = (language: string | null | undefined): string => {
  const id = (language ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^\w+#.-]+/g, "-");
  return ALIASES.get(id) ?? id;
};

export const codeLanguageLabel = (id: string): string => codeLanguages.find((l) => l.id === id)?.label ?? id;

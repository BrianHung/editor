import { DocsFrame } from "@brianhung/docs-ui";

// The sidebar stays as the docs' pages change under it.
export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsFrame>{children}</DocsFrame>;
}

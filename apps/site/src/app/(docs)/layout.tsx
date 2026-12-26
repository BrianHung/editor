import { DocsFrame } from "@brianhung/docs-ui";
import { ContentStart } from "@/components/skip-to-content";

// The sidebar stays as the docs' pages change under it.
export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <DocsFrame>
      <ContentStart />
      {children}
    </DocsFrame>
  );
}

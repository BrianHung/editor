import { DocsRoot } from "@brianhung/docs-ui/server";
import { Providers } from "@/components/providers";
import { site } from "@/lib/site";
import "./globals.css";

export { viewport } from "@brianhung/docs-ui/server";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <DocsRoot
      site={site}
      Providers={Providers}
      footer={
        <>
          Built on{" "}
          <a href="https://prosemirror.net" className="underline decoration-current/30 underline-offset-4 transition-colors hover:text-foreground hover:decoration-current">
            ProseMirror
          </a>
          . MIT License.
        </>
      }
    >
      {children}
    </DocsRoot>
  );
}

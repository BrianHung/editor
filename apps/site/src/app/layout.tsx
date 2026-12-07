import { DocsRoot } from "@brianhung/docs-ui/server";
import { Providers } from "@/components/providers";
import { site } from "@/lib/site";
import "./globals.css";

export { viewport } from "@brianhung/docs-ui/server";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <DocsRoot site={site} Providers={Providers}>
      {children}
    </DocsRoot>
  );
}

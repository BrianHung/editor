import { SiteProvider, SiteShell, themeScript } from "@brianhung/docs-ui";
import type { Viewport } from "next";
import { Providers } from "@/components/providers";
import { site } from "@/lib/site";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The head script sets `.dark` and `.apple` before the first paint
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: the site's own script */}
        <script dangerouslySetInnerHTML={{ __html: themeScript(site.themeKey) }} />
      </head>
      <body>
        <Providers>
          <SiteProvider site={site}>
            <SiteShell
              footer={
                <>
                  Built on{" "}
                  <a
                    href="https://prosemirror.net"
                    className="underline decoration-current/30 underline-offset-4 transition-colors hover:text-foreground hover:decoration-current"
                  >
                    ProseMirror
                  </a>
                  . MIT License.
                </>
              }
            >
              {children}
            </SiteShell>
          </SiteProvider>
        </Providers>
      </body>
    </html>
  );
}

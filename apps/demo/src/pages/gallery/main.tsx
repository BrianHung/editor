import { createRoot } from "react-dom/client";
import { SiteShell } from "@/components/site/shell";
import { GalleryPage } from "./gallery";
import "@/globals.css";

createRoot(document.getElementById("root")!).render(
  <SiteShell page="gallery" width="wide">
    <main className="mx-auto max-w-[1400px] px-4 pt-10 sm:px-6 sm:pt-14">
      <div className="mb-6 flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Gallery</h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          Every surface in every appStyle. Each is a registry component under a appStyle's tokens, so View Code shows the file you install. The scenes place
          them in an app's own layout.
        </p>
      </div>
      <GalleryPage />
    </main>
  </SiteShell>,
);

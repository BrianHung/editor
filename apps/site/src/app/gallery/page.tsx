import { pageMetadata } from "@brianhung/docs-ui/server";
import { SceneFonts } from "@/components/fonts";
import { GalleryPage } from "@/pages/gallery/gallery";
import { site } from "@/lib/site";

export const metadata = pageMetadata(site, {
  path: "/gallery/",
  heading: "Gallery",
  description: "Page editors, message boxes, slash menus, formatting toolbars, and equation editors for React, in five looks.",
});

export default function Gallery() {
  return (
    <main className="mx-auto max-w-[1400px] px-4 pt-10 sm:px-6 sm:pt-14">
      <SceneFonts />
      <div className="mb-6 flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Gallery</h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          Every surface in every appStyle. Each is a registry component under a appStyle's tokens, so View Code shows the file you install. The scenes place
          them in an app's own layout.
        </p>
      </div>
      <GalleryPage />
    </main>
  );
}

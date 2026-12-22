import { WidePage } from "@brianhung/docs-ui";
import { pageMetadata } from "@brianhung/docs-ui/server";
import { SceneFonts } from "@/components/fonts";
import { GalleryHash } from "@/components/gallery-hash";
import { ContentStart } from "@/components/skip-to-content";
import { GalleryPage } from "@/pages/gallery/gallery";
import { site } from "@/lib/site";

export const metadata = pageMetadata(site, {
  path: "/gallery/",
  heading: "Gallery",
  description: "Page editors, message boxes, slash menus, formatting toolbars, and equation editors for React, in five styles.",
});

export default function Gallery() {
  return (
    <WidePage
      title="Gallery"
      description="Every surface in every style. Each is a registry component under its style's tokens, so View Code shows the file you install. The scenes place them in an app's own layout."
    >
      <SceneFonts />
      <ContentStart />
      <GalleryHash>
        <GalleryPage />
      </GalleryHash>
    </WidePage>
  );
}

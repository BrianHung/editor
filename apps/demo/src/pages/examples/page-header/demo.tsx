import { definePage, PageEditor } from "@/components/page-editor";
import { PageHeader, PageSettingsMenu } from "@/components/ui/page-header";

// A title as the page's first node, and its cover, icon and typeface as the document's own settings.
const extension = definePage({ title: "Untitled" });

export function PageHeaderDemo() {
  return (
    // An icon's room and a wide block's width as they were while they ignored this page's header padding and text column.
    <div className="relative w-full max-w-3xl [--editor-page-content-width:560px] [--editor-page-cover-height:180px] [--editor-page-gutter:24px] [--editor-page-header-padding:48px] [--editor-page-icon-padding:80px] [--editor-page-wide-width:100%]">
      <PageEditor
        extension={extension}
        header={<PageHeader />}
        className="w-full pb-10"
        defaultContent="<h1 data-page-title>Field notes</h1><p>Point at the title for Add icon and Add cover. The ⋯ menu sets the typeface and the text's size.</p><p></p>"
      >
        <PageSettingsMenu className="absolute top-2 right-2 z-10" />
      </PageEditor>
    </div>
  );
}

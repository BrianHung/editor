/**
 * The page's first stop for the keys, shown only while focused: it goes past the header and the
 * sidebar's pages to `ContentStart`, so the keys reach a page's editor in a press or two.
 */
export function SkipToContent() {
  return (
    <a
      href="#content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:font-medium focus:text-foreground focus:text-sm focus:shadow-md focus:outline-2 focus:outline-ring"
    >
      Skip to content
    </a>
  );
}

/** Where `SkipToContent` goes: put it just before the page's content. Out of the layout's flow. */
export function ContentStart() {
  return <span id="content" tabIndex={-1} className="sr-only" />;
}

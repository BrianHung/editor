const FONTS =
  "https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,300..900;1,300..900&family=Literata:ital,opsz,wght@0,7..72,200..900;1,7..72,200..900&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&family=Lato:ital,wght@0,400;0,700;0,900;1,400&display=swap";

// The gallery's styles set their apps' own fonts, imported where a page draws them. Not a stylesheet
// link: React hints one as a resource, and Next's prefetch of every page that links here would
// preload the fonts on pages that never use them.
export function SceneFonts() {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <style>{`@import url("${FONTS}");`}</style>
    </>
  );
}

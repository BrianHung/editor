import { CopyButton, LanguageButton, WrapButton } from "./parts";

/**
 * The header `defineCodeBlockViews` draws by default: the language at the start, which opens the
 * language menu, and Copy and Wrap grouped at the end (`[data-slot=code-actions]`). Unstyled but for
 * this package's `styles.css`: compose the parts, `CodeBlock.LanguageButton`, `CodeBlock.CopyButton`
 * and `CodeBlock.WrapButton`, for your own.
 */
export function CodeBlockHeader() {
  return (
    <>
      <LanguageButton />
      <span data-slot="code-actions">
        <CopyButton />
        <WrapButton />
      </span>
    </>
  );
}

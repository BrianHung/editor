import { Part, type PartProps } from "@editor-components/react";
import { forwardRef, type MouseEvent, type MouseEventHandler } from "react";
import { useCodeBlockLabels } from "./labels";
import { useCodeBlock } from "./use-code-block";

/** Props for `CodeBlock.LanguageButton`, `CodeBlock.CopyButton` and `CodeBlock.WrapButton`. */
export type ButtonProps = Omit<PartProps<"button">, "type">;

// Pressing a header button leaves the selection, and focus, in the code. Handlers given (a
// tooltip's) run too.
const keepFocus = (onMouseDown?: MouseEventHandler<HTMLButtonElement>) => (e: MouseEvent<HTMLButtonElement>) => {
  e.preventDefault();
  onMouseDown?.(e);
};
const then = (onClick: MouseEventHandler<HTMLButtonElement> | undefined, action: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  onClick?.(e);
  action();
};

/**
 * The block's language (`[data-slot=code-language]`), which opens its language menu: disabled in a
 * read-only editor. Children replace the label (a chevron after it, say).
 */
export const LanguageButton = forwardRef<HTMLButtonElement, ButtonProps>(function LanguageButton({ children, onMouseDown, onClick, render, ...props }, ref) {
  const { label, editable, menuOpen, setMenuOpen } = useCodeBlock();
  const labels = useCodeBlockLabels();
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="code-language"
        aria-label={`${labels.language}: ${label}`}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        aria-disabled={editable ? undefined : true}
        {...props}
        onMouseDown={keepFocus(onMouseDown)}
        ref={ref}
        onClick={then(onClick, () => setMenuOpen(!menuOpen))}
      >
        {children ?? label}
      </button>
    </Part>
  );
});

/**
 * Copy (`[data-slot=code-copy]`): the block's text to the clipboard, `data-copied` for a moment
 * after. Children replace its icon, a copy icon that turns to a check.
 */
export const CopyButton = forwardRef<HTMLButtonElement, ButtonProps>(function CopyButton({ children, onMouseDown, onClick, render, ...props }, ref) {
  const { copied, copy } = useCodeBlock();
  const labels = useCodeBlockLabels();
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="code-copy"
        data-copied={copied ? "" : undefined}
        aria-label={labels.copy}
        {...props}
        onMouseDown={keepFocus(onMouseDown)}
        ref={ref}
        onClick={then(onClick, copy)}
      >
        {children ?? (copied ? <Icon d={CHECK} /> : <Icon d={COPY} />)}
      </button>
    </Part>
  );
});

/**
 * Wrap (`[data-slot=code-wrap]`), pressed while long lines wrap; none in a read-only editor.
 * Children replace its icon.
 */
export const WrapButton = forwardRef<HTMLButtonElement, ButtonProps>(function WrapButton({ children, onMouseDown, onClick, render, ...props }, ref) {
  const { editable, wrap, toggleWrap } = useCodeBlock();
  const labels = useCodeBlockLabels();
  if (!editable) return null;
  return (
    <Part render={render}>
      <button
        type="button"
        data-slot="code-wrap"
        aria-label={labels.wrap}
        aria-pressed={wrap}
        {...props}
        onMouseDown={keepFocus(onMouseDown)}
        ref={ref}
        onClick={then(onClick, toggleWrap)}
      >
        {children ?? <Icon d={WRAP} />}
      </button>
    </Part>
  );
});

const COPY =
  "M5.5 5.5V3.75c0-.69.56-1.25 1.25-1.25h5.5c.69 0 1.25.56 1.25 1.25v5.5c0 .69-.56 1.25-1.25 1.25H10.5M3.75 5.5h5.5c.69 0 1.25.56 1.25 1.25v5.5c0 .69-.56 1.25-1.25 1.25h-5.5c-.69 0-1.25-.56-1.25-1.25v-5.5c0-.69.56-1.25 1.25-1.25Z";
const CHECK = "m3.5 8.5 3 3 6-7";
const WRAP = "M2.5 4h11M2.5 8h9a2 2 0 0 1 0 4H8.5m1.5-1.75L8.25 12 10 13.75M2.5 12h3";

function Icon({ d }: { d: string }) {
  return (
    <svg
      aria-hidden
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

/**
 * The header's default: the language at the start, which opens the language menu, and Copy and Wrap
 * grouped at the end (`[data-slot=code-actions]`). Unstyled but for this package's `styles.css`: compose the
 * parts, `CodeBlock.LanguageButton`, `CodeBlock.CopyButton` and `CodeBlock.WrapButton`, for your own.
 */
export function Header() {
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

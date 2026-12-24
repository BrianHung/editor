import { keepFocus, type PartDataAttributes, type PartProps, type PartState, useNodeAttributes, usePhrase, withStyle } from "@editor-components/react";
import { defaultAction, slotAttribute, usePart } from "@editor-components/react/utils";
import { forwardRef } from "react";
import { useCodeBlock } from "./use-code-block";

/** The header lets presses through to the text under it; its buttons take them, and a tap is never a zoom. */
const PRESSABLE = { pointerEvents: "auto", touchAction: "manipulation" } as const;

/** Props for `CodeBlock.LanguageButton` and `CodeBlock.WrapButton`. */
export type ButtonProps = Omit<PartProps<"button">, "type">;

/**
 * The block's language (`[data-slot=code-language]`), which opens its language menu: disabled in a
 * read-only editor. Children replace the label (a chevron after it, say).
 */
export const LanguageButton = forwardRef<HTMLButtonElement, ButtonProps>(function LanguageButton({ children, onMouseDown, onClick, render, ...props }, ref) {
  const { label, editable, menuOpen, setMenuOpen } = useCodeBlock();
  const say = usePhrase();
  return usePart({
    base: withStyle(useNodeAttributes("code-language", useCodeBlock().node), PRESSABLE),
    render,
    ref,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "code-language",
      "aria-label": say("Language: $1", label),
      "aria-haspopup": "dialog",
      "aria-expanded": menuOpen,
      "aria-disabled": editable ? undefined : true,
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => setMenuOpen(!menuOpen)),
      children: children ?? label,
    },
  });
});

export const LanguageButtonDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The copy button's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface CopyButtonState extends PartState {
  /** The text was copied a moment ago. */
  copied: boolean;
}

/** Props for `CodeBlock.CopyButton`. */
export type CopyButtonProps = Omit<PartProps<"button", CopyButtonState>, "type">;

/**
 * Copy (`[data-slot=code-copy]`): the block's text to the clipboard, `data-copied` for a moment
 * after. Children replace its icon, a copy icon that turns to a check.
 */
export const CopyButton = forwardRef<HTMLButtonElement, CopyButtonProps>(function CopyButton({ children, onMouseDown, onClick, render, ...props }, ref) {
  const { copied, copy } = useCodeBlock();
  const say = usePhrase();
  return usePart({
    base: withStyle(useNodeAttributes("code-copy", useCodeBlock().node), PRESSABLE),
    render,
    ref,
    state: { copied } satisfies CopyButtonState,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "code-copy",
      "aria-label": say("Copy code"),
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => copy()),
      children: children ?? <Icon d={copied ? CHECK : COPY} />,
    },
  });
});

export const CopyButtonDataAttributes = {
  ...slotAttribute,
  /** Present for a moment after a copy. */
  copied: "data-copied",
} as const satisfies PartDataAttributes<CopyButtonState>;

/**
 * Wrap (`[data-slot=code-wrap]`), pressed while long lines wrap; none in a read-only editor.
 * Children replace its icon.
 */
export const WrapButton = forwardRef<HTMLButtonElement, ButtonProps>(function WrapButton({ children, onMouseDown, onClick, render, ...props }, ref) {
  const { editable, wrap, toggleWrap } = useCodeBlock();
  const say = usePhrase();
  return usePart({
    base: withStyle(useNodeAttributes("code-wrap", useCodeBlock().node), PRESSABLE),
    render,
    ref,
    enabled: editable,
    defaultTagName: "button",
    props: {
      type: "button",
      "data-slot": "code-wrap",
      "aria-label": say("Wrap code"),
      "aria-pressed": wrap,
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => toggleWrap()),
      children: children ?? <Icon d={WRAP} />,
    },
  });
});

export const WrapButtonDataAttributes = slotAttribute satisfies PartDataAttributes;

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

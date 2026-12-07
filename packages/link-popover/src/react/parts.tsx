import { type ComponentPropsWithoutRef, createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { isSafeURL } from "@editor-components/core";
import { normalizeHref } from "@editor-components/extensions/link";
import { mergeProps, useButton, useLink, useTextField } from "react-aria";
import { LinkPopoverLabels } from "./labels";
import type { UseLinkPopover } from "./use-link-popover";

const PopoverContext = createContext<UseLinkPopover | null>(null);

function usePopover(part: string): UseLinkPopover {
  const value = useContext(PopoverContext);
  if (!value) throw new Error(`<LinkPopover.${part}> must be inside <LinkPopover.Root>.`);
  return value;
}

/** Gives the parts the popover from `useLinkPopover`, so the component that made it can position it. */
export function Root({ value, children }: { value: UseLinkPopover; children?: ReactNode }) {
  return <PopoverContext.Provider value={value}>{children}</PopoverContext.Provider>;
}

type InputProps = Omit<ComponentPropsWithoutRef<"input">, "value" | "defaultValue" | "onChange" | "type"> & {
  /** What Enter links to instead of the typed href, when something is picked: a highlighted suggestion's href. */
  enterHref?: () => string | undefined;
};

/**
 * The href field, focused with its text selected as it mounts. Enter submits (`enterHref`'s, when
 * it gives one), Escape closes and gives the text its focus back. `aria-invalid` and
 * `data-invalid` after an href that isn't a link.
 */
export function Input({ "aria-label": label, placeholder, enterHref, ...props }: InputProps) {
  const popover = usePopover("Input");
  const labels = useContext(LinkPopoverLabels);
  const ref = useRef<HTMLInputElement>(null);
  const { inputProps } = useTextField(
    {
      "aria-label": label ?? labels.field,
      placeholder: placeholder ?? labels.placeholder,
      type: "url",
      value: popover.href,
      onChange: popover.setHref,
      isInvalid: popover.invalid,
      onKeyDown: (e) => {
        if (e.nativeEvent.isComposing) return e.continuePropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          popover.submit(enterHref?.());
        } else if (e.key === "Escape") {
          e.preventDefault();
          popover.close();
        } else e.continuePropagation();
      },
    },
    ref,
  );
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);
  return (
    <input
      {...mergeProps(props, inputProps)}
      ref={ref}
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      data-slot="link-popover-input"
      data-invalid={popover.invalid || undefined}
    />
  );
}

/**
 * The link itself, opening in a new tab. Its text is the href unless you give children. Renders
 * nothing for an href `isSafeURL` refuses (a `javascript:` link from stored JSON, or one being typed).
 */
export function Open({ children, ...props }: Omit<ComponentPropsWithoutRef<"a">, "href">) {
  const popover = usePopover("Open");
  const ref = useRef<HTMLAnchorElement>(null);
  const { linkProps } = useLink({ elementType: "a" }, ref);
  const href = popover.link?.href ?? (popover.href ? normalizeHref(popover.href) : null);
  if (!href || !isSafeURL(href)) return null;
  return (
    <a target="_blank" rel="noopener noreferrer" {...mergeProps(props, linkProps)} ref={ref} href={href} data-slot="link-popover-open">
      {children ?? href}
    </a>
  );
}

type ButtonProps = Omit<ComponentPropsWithoutRef<"button">, "onClick" | "type">;

function Action({ slot, onPress, disabled, label, children, ...props }: ButtonProps & { slot: string; onPress: () => void; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { buttonProps } = useButton({ onPress, isDisabled: disabled, "aria-label": props["aria-label"] ?? label }, ref);
  return (
    <button {...mergeProps(props, buttonProps)} ref={ref} data-slot={slot}>
      {children ?? label}
    </button>
  );
}

/** Switches to edit mode. Disabled in an editor that can't be changed. */
export function Edit({ disabled, ...props }: ButtonProps) {
  const popover = usePopover("Edit");
  const labels = useContext(LinkPopoverLabels);
  return <Action {...props} slot="link-popover-edit" label={labels.edit} onPress={popover.edit} disabled={disabled || !popover.editable} />;
}

/** Takes the link off, all of it. Disabled in an editor that can't be changed. */
export function Remove({ disabled, ...props }: ButtonProps) {
  const popover = usePopover("Remove");
  const labels = useContext(LinkPopoverLabels);
  return <Action {...props} slot="link-popover-remove" label={labels.remove} onPress={popover.remove} disabled={disabled || !popover.editable} />;
}

/** Copies the href. `data-copied` for two seconds after. */
export function Copy({ disabled, ...props }: ButtonProps) {
  const popover = usePopover("Copy");
  const labels = useContext(LinkPopoverLabels);
  const href = popover.link?.href ?? popover.href;
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => {
    navigator.clipboard?.writeText(href).then(
      () => setCopied(true),
      () => {},
    );
  };
  return <Action {...props} slot="link-popover-copy" label={labels.copy} onPress={copy} disabled={disabled || !href} data-copied={copied || undefined} />;
}

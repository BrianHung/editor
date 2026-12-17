import { createContext, forwardRef, type ReactNode, useContext, useEffect } from "react";
import { isSafeURL } from "@editor-components/extensions/link";
import { fieldKeyDown, useCopy, Part, type PartProps } from "@editor-components/react";
import { normalizeHref } from "@editor-components/extensions/link";
import { mergeProps, useButton, useLink, useObjectRef, useTextField } from "react-aria";
import { useLinkPopoverLabels } from "./labels";
import type { UseLinkPopover } from "./use-link-popover";
import { editorError } from "@editor-components/core/internal";

const PopoverContext = createContext<UseLinkPopover | null>(null);

function usePopover(part: string): UseLinkPopover {
  const value = useContext(PopoverContext);
  if (!value) throw editorError("link-popover/outside-root", `<LinkPopover.${part}> must be inside <LinkPopover.Root>.`);
  return value;
}

/** Props for `LinkPopover.Root`. */
export interface RootProps {
  /** What `useLinkPopover()` returns, for the parts inside. */
  value: UseLinkPopover;
  /** The parts. */
  children?: ReactNode | undefined;
}

/** Gives the parts the popover from `useLinkPopover`, so the component that made it can position it. */
export function Root({ value, children }: RootProps) {
  return <PopoverContext.Provider value={value}>{children}</PopoverContext.Provider>;
}

/** Props for `LinkPopover.Input`. */
export type InputProps = Omit<PartProps<"input">, "value" | "defaultValue" | "onChange" | "type"> & {
  /** What Enter links to instead of the typed href, when something is picked: a highlighted suggestion's href. */
  enterHref?: (() => string | undefined) | undefined;
};

/**
 * The href field, focused with its text selected as it mounts. Enter submits (`enterHref`'s, when
 * it gives one), Escape closes and gives the text its focus back, unless the app's `onKeyDown`
 * prevented the default. `aria-invalid` and
 * `data-invalid` after an href that isn't a link.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ "aria-label": label, placeholder, enterHref, render, ...props }, forwarded) {
  const popover = usePopover("Input");
  const labels = useLinkPopoverLabels();
  const ref = useObjectRef(forwarded);
  const { inputProps } = useTextField(
    {
      "aria-label": label ?? labels.field,
      placeholder: placeholder ?? labels.placeholder,
      type: "url",
      value: popover.href,
      onChange: popover.setHref,
      isInvalid: popover.invalid,
      // The app's own handler runs first, through mergeProps (a suggestion list over the field).
      onKeyDown: fieldKeyDown(
        undefined,
        (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            popover.submit(enterHref?.());
          } else if (e.key === "Escape") {
            e.preventDefault();
            popover.close();
          } else e.continuePropagation();
        },
        (e) => e.continuePropagation(),
      ),
    },
    ref,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it mounts, whatever ref the caller passes.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);
  return (
    <Part render={render}>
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
    </Part>
  );
});

/** Props for `LinkPopover.Open`. */
export type OpenProps = Omit<PartProps<"a">, "href">;

/**
 * The link itself, opening in a new tab. Its text is the href unless you give children. Renders
 * nothing for an href `isSafeURL` refuses (a `javascript:` link from stored JSON, or one being typed).
 */
export const Open = forwardRef<HTMLAnchorElement, OpenProps>(function Open({ children, render, ...props }, forwarded) {
  const popover = usePopover("Open");
  const ref = useObjectRef(forwarded);
  const { linkProps } = useLink({ elementType: "a" }, ref);
  const href = popover.link?.href ?? (popover.href ? normalizeHref(popover.href) : null);
  if (!href || !isSafeURL(href)) return null;
  return (
    <Part render={render}>
      <a target="_blank" rel="noopener noreferrer" {...mergeProps(props, linkProps)} ref={ref} href={href} data-slot="link-popover-open">
        {children ?? href}
      </a>
    </Part>
  );
});

/** Props for the popover's buttons: `LinkPopover.Edit`, `Remove` and `Copy`. */
export type ButtonProps = Omit<PartProps<"button">, "onClick" | "type">;

const Action = forwardRef<HTMLButtonElement, ButtonProps & { slot: string; onPress: () => void; label: string }>(function Action(
  { slot, onPress, disabled, label, children, render, ...props },
  forwarded,
) {
  const ref = useObjectRef(forwarded);
  const { buttonProps } = useButton({ onPress, isDisabled: !!disabled, "aria-label": props["aria-label"] ?? label }, ref);
  return (
    <Part render={render}>
      <button {...mergeProps(props, buttonProps)} ref={ref} data-slot={slot}>
        {children ?? label}
      </button>
    </Part>
  );
});

/** Switches to edit mode. Disabled in an editor that can't be changed. */
export const Edit = forwardRef<HTMLButtonElement, ButtonProps>(function Edit({ disabled, ...props }, ref) {
  const popover = usePopover("Edit");
  const labels = useLinkPopoverLabels();
  return <Action {...props} ref={ref} slot="link-popover-edit" label={labels.edit} onPress={popover.edit} disabled={disabled || !popover.editable} />;
});

/** Takes the link off, all of it. Disabled in an editor that can't be changed. */
export const Remove = forwardRef<HTMLButtonElement, ButtonProps>(function Remove({ disabled, ...props }, ref) {
  const popover = usePopover("Remove");
  const labels = useLinkPopoverLabels();
  return <Action {...props} ref={ref} slot="link-popover-remove" label={labels.remove} onPress={popover.remove} disabled={disabled || !popover.editable} />;
});

/** Copies the href. `data-copied` for two seconds after. */
export const Copy = forwardRef<HTMLButtonElement, ButtonProps>(function Copy({ disabled, ...props }, ref) {
  const popover = usePopover("Copy");
  const labels = useLinkPopoverLabels();
  const href = popover.link?.href ?? popover.href;
  const { copied, copy } = useCopy({ duration: 2000 });
  return (
    <Action
      {...props}
      ref={ref}
      slot="link-popover-copy"
      label={labels.copy}
      onPress={() => copy(href)}
      disabled={disabled || !href}
      data-copied={copied || undefined}
    />
  );
});

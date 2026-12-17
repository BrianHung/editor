import { useRender } from "@base-ui/react/use-render";
import { type ChangeEvent, createContext, forwardRef, type ReactNode, useContext, useEffect, useRef } from "react";
import { isSafeURL, normalizeHref } from "@editor-components/extensions/link";
import { defaultAction, fieldKeyDown, useCopy } from "@editor-components/react";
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
export type InputProps = Omit<useRender.ComponentProps<"input">, "value" | "defaultValue" | "onChange" | "type"> & {
  /** What Enter links to instead of the typed href, when something is picked: a highlighted suggestion's href. */
  enterHref?: (() => string | undefined) | undefined;
};

/**
 * The href field, focused with its text selected as it mounts. Enter submits (`enterHref`'s, when
 * it gives one), Escape closes and gives the text its focus back, unless the app's `onKeyDown`
 * prevented the default. `aria-invalid` and `data-invalid` after an href that isn't a link.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ enterHref, onKeyDown, render, ...props }, forwarded) {
  const popover = usePopover("Input");
  const labels = useLinkPopoverLabels();
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);
  return useRender({
    render,
    ref: [ref, forwarded],
    state: { invalid: popover.invalid },
    defaultTagName: "input",
    props: {
      "aria-label": labels.field,
      placeholder: labels.placeholder,
      autoComplete: "off",
      autoCapitalize: "off",
      autoCorrect: "off",
      spellCheck: false,
      ...props,
      type: "url",
      "data-slot": "link-popover-input",
      value: popover.href,
      "aria-invalid": popover.invalid || undefined,
      onChange: (e: ChangeEvent<HTMLInputElement>) => popover.setHref(e.currentTarget.value),
      // The app's handler first: a suggestion list over the field takes the arrows and Enter.
      onKeyDown: fieldKeyDown(onKeyDown, (e) => {
        if (e.key === "Enter") popover.submit(enterHref?.());
        else if (e.key === "Escape") popover.close();
        else return;
        e.preventDefault();
        // The popover's own Escape, and the page's keys, never see a key the field took.
        e.stopPropagation();
      }),
    },
  });
});

/** Props for `LinkPopover.Open`. */
export type OpenProps = Omit<useRender.ComponentProps<"a">, "href">;

/**
 * The link itself, opening in a new tab. Its text is the href unless you give children. Renders
 * nothing for an href `isSafeURL` refuses (a `javascript:` link from stored JSON, or one being typed).
 */
export const Open = forwardRef<HTMLAnchorElement, OpenProps>(function Open({ children, render, ...props }, ref) {
  const popover = usePopover("Open");
  const href = popover.link?.href ?? (popover.href ? normalizeHref(popover.href) : null);
  return useRender({
    render,
    ref,
    enabled: !!href && isSafeURL(href),
    defaultTagName: "a",
    props: { target: "_blank", rel: "noopener noreferrer", ...props, href: href ?? undefined, "data-slot": "link-popover-open", children: children ?? href },
  });
});

/** Props for the popover's buttons: `LinkPopover.Edit`, `Remove` and `Copy`. */
export type ButtonProps = Omit<useRender.ComponentProps<"button">, "type">;

interface ActionProps extends ButtonProps {
  slot: string;
  label: string;
  action: () => void;
}

const Action = forwardRef<HTMLButtonElement, ActionProps>(function Action({ slot, label, action, onClick, children, render, ...props }, ref) {
  return useRender({
    render,
    ref,
    defaultTagName: "button",
    props: { type: "button", "aria-label": label, ...props, "data-slot": slot, onClick: defaultAction(onClick, action), children: children ?? label },
  });
});

/** Switches to edit mode. Disabled in an editor that can't be changed. */
export const Edit = forwardRef<HTMLButtonElement, ButtonProps>(function Edit({ disabled, ...props }, ref) {
  const popover = usePopover("Edit");
  const labels = useLinkPopoverLabels();
  return <Action {...props} ref={ref} slot="link-popover-edit" label={labels.edit} action={popover.edit} disabled={disabled || !popover.editable} />;
});

/** Takes the link off, all of it. Disabled in an editor that can't be changed. */
export const Remove = forwardRef<HTMLButtonElement, ButtonProps>(function Remove({ disabled, ...props }, ref) {
  const popover = usePopover("Remove");
  const labels = useLinkPopoverLabels();
  return <Action {...props} ref={ref} slot="link-popover-remove" label={labels.remove} action={popover.remove} disabled={disabled || !popover.editable} />;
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
      action={() => copy(href)}
      disabled={disabled || !href}
      data-copied={copied || undefined}
    />
  );
});

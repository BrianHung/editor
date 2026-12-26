import { type ChangeEvent, createContext, forwardRef, type ReactNode, useContext, useEffect, useRef } from "react";
import { link } from "@editor-components/extensions/link";
import { fieldKeyDown, type PartDataAttributes, type PartProps, type PartState, usePhrase } from "@editor-components/react";
import { defaultAction, slotAttribute, usePart, useCopy } from "@editor-components/react/utils";
import type { UseLinkPopover } from "./use-link-popover";
import { editorError } from "@editor-components/core";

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

/** The href field's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface InputState extends PartState {
  /** The href submitted isn't a link. */
  invalid: boolean;
}

/** Props for `LinkPopover.Input`. */
export type InputProps = Omit<PartProps<"input", InputState>, "value" | "defaultValue" | "onChange" | "type"> & {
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
  const say = usePhrase();
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);
  return usePart({
    render,
    ref: [ref, forwarded],
    state: { invalid: popover.invalid } satisfies InputState,
    defaultTagName: "input",
    props: {
      "aria-label": say("Link"),
      placeholder: say("Paste or type a link"),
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

export const InputDataAttributes = {
  ...slotAttribute,
  /** Present after an href that isn't a link. */
  invalid: "data-invalid",
} as const satisfies PartDataAttributes<InputState>;

/** Props for `LinkPopover.Open`. */
export type OpenProps = Omit<PartProps<"a">, "href">;

/**
 * The link itself, opening in a new tab. Its text is the href unless you give children. Renders
 * nothing for an href `link.isSafeURL` refuses (a `javascript:` link from stored JSON, or one being typed).
 */
export const Open = forwardRef<HTMLAnchorElement, OpenProps>(function Open({ children, render, ...props }, ref) {
  const popover = usePopover("Open");
  const href = popover.link?.href ?? (popover.href ? link.normalizeHref(popover.href) : null);
  return usePart({
    render,
    ref,
    enabled: !!href && link.isSafeURL(href),
    defaultTagName: "a",
    props: { target: "_blank", rel: "noopener noreferrer", ...props, href: href ?? undefined, "data-slot": "link-popover-open", children: children ?? href },
  });
});

export const OpenDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Props for the popover's buttons: `LinkPopover.Edit`, `Remove` and `Copy`. */
export type ButtonProps = Omit<PartProps<"button">, "type">;

interface ActionProps extends ButtonProps {
  "data-slot": string;
  /** Its name and text, in English: a phrase. */
  label: string;
  action: () => void;
}

const Action = forwardRef<HTMLButtonElement, ActionProps>(function Action({ label, action, onClick, children, render, ...props }, ref) {
  const name = usePhrase()(label);
  return usePart({
    render,
    ref,
    defaultTagName: "button",
    props: { type: "button", "aria-label": name, ...props, onClick: defaultAction(onClick, action), children: children ?? name },
  });
});

/** Switches to edit mode. Disabled in an editor that can't be changed. */
export const Edit = forwardRef<HTMLButtonElement, ButtonProps>(function Edit({ disabled, ...props }, ref) {
  const popover = usePopover("Edit");
  return <Action {...props} ref={ref} data-slot="link-popover-edit" label="Edit link" action={popover.edit} disabled={disabled || !popover.editable} />;
});

export const EditDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Takes the link off, all of it. Disabled in an editor that can't be changed. */
export const Remove = forwardRef<HTMLButtonElement, ButtonProps>(function Remove({ disabled, ...props }, ref) {
  const popover = usePopover("Remove");
  return <Action {...props} ref={ref} data-slot="link-popover-remove" label="Remove link" action={popover.remove} disabled={disabled || !popover.editable} />;
});

export const RemoveDataAttributes = slotAttribute satisfies PartDataAttributes;

/** Copies the href. `data-copied` for two seconds after. */
export const Copy = forwardRef<HTMLButtonElement, ButtonProps>(function Copy({ disabled, ...props }, ref) {
  const popover = usePopover("Copy");
  const href = popover.link?.href ?? popover.href;
  const { copied, copy } = useCopy({ duration: 2000 });
  return (
    <Action
      {...props}
      ref={ref}
      data-slot="link-popover-copy"
      label="Copy link"
      action={() => copy(href)}
      disabled={disabled || !href}
      data-copied={copied || undefined}
    />
  );
});

export const CopyDataAttributes = {
  ...slotAttribute,
  /** Present for two seconds after a copy. */
  copied: "data-copied",
} as const satisfies PartDataAttributes;

// chatgpt's copy of registry/model-menu.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { usePhrase } from "@editor-components/react";
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";
import { EditorMenuRadioGroup, EditorMenuRadioItem } from "@/registry/styles/chatgpt/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

/** A model, or any one of a few choices like it: a mode, an effort. */
export interface ModelOption {
  id: string;
  label: ReactNode;
  /** Under the label, and wrapping: what it is for, or a note ("Leaving on December 23"). */
  description?: ReactNode | undefined;
  /** Beside the label: a pill ("Recommended"). */
  aside?: ReactNode | undefined;
}

/** What a list of choices takes: the choices, the one in use, and what to do with another. */
export interface ModelChoicesProps {
  options: readonly ModelOption[];
  value: string;
  onValueChange: (id: string) => void;
  /** Classes for each choice's row. */
  itemClassName?: string | undefined;
}

/** A choice's label, with its aside, over its description. */
export function ModelOptionLabel({ option, className, ...props }: Omit<ComponentProps<"span">, "children"> & { option: ModelOption }) {
  return (
    <span data-slot="model-menu-option" className={cn("flex min-w-0 flex-1 flex-col whitespace-normal", className)} {...props}>
      <span className="flex items-center gap-2">
        {option.label}
        {option.aside}
      </span>
      {option.description && (
        <span data-slot="model-menu-option-description" className="group-data-highlighted/item:focus-visible:text-inherit text-foreground/60 dark:text-muted-foreground text-[length:13px] leading-4.25">
          {option.description}
        </span>
      )}
    </span>
  );
}

/** The choices as a menu's radio rows, the one in use checked: in an `EditorMenuContent`. */
export function ModelMenuItems({
  options,
  value,
  onValueChange,
  itemClassName,
  ...props
}: Omit<ComponentProps<typeof EditorMenuRadioGroup>, "value" | "onValueChange" | "children"> & ModelChoicesProps) {
  return (
    <EditorMenuRadioGroup data-slot="model-menu" value={value} onValueChange={(id: string) => onValueChange(id)} {...props}>
      {options.map((option) => (
        <EditorMenuRadioItem key={option.id} value={option.id} className={itemClassName}>
          <ModelOptionLabel option={option} />
        </EditorMenuRadioItem>
      ))}
    </EditorMenuRadioGroup>
  );
}

/**
 * The choices as a radio group of their own, for a panel that isn't a menu, a check on the one in
 * use. It takes focus on that one as it mounts, for the arrows to move from.
 */
export function ModelList({
  options,
  value,
  onValueChange,
  itemClassName,
  className,
  ref,
  ...props
}: Omit<ComponentProps<typeof RadioGroup>, "value" | "onValueChange" | "children"> & ModelChoicesProps) {
  const list = useRef<HTMLDivElement>(null);
  const listRef = useMergedDOMRefs(list ?? null, ref ?? null);
  const say = usePhrase();
  useEffect(() => {
    list.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, []);
  return (
    <RadioGroup
      ref={listRef}
      data-slot="model-menu-list"
      aria-label={say("Model")}
      value={value}
      onValueChange={(id) => onValueChange(String(id))}
      className={cn("flex flex-col", className)}
      {...props}
    >
      {options.map((option) => (
        <Radio.Root key={option.id} value={option.id} className={cn("flex items-center gap-2 text-left", itemClassName)}>
          <ModelOptionLabel option={option} />
          <Radio.Indicator className="flex size-4 items-center justify-center">
            <EditorIcons.check className="size-3.5" />
          </Radio.Indicator>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}

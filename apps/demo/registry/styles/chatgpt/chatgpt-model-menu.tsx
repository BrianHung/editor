// chatgpt's copy of registry/blocks/chatgpt-composer/chatgpt-model-menu.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
import { Slider } from "@base-ui/react/slider";
import { useEditorView } from "@editor-components/react";
import { type ComponentProps, useState } from "react";
import { efforts } from "@/registry/styles/chatgpt/chatgpt-menus";
import { EditorTooltip } from "@/registry/styles/chatgpt/editor-tooltip";
import { ModelList, type ModelOption } from "@/registry/styles/chatgpt/model-menu";
import { HOVER, OPEN, RING } from "@/registry/styles/chatgpt/chatgpt-ui";
import { EditorPopoverContent } from "@/components/ui/editor-popover";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

const MODELS: ModelOption[] = [
  { id: "gpt-6.2", label: "GPT-6.2" },
  { id: "gpt-6", label: "GPT-6" },
  { id: "gpt-5.6", label: "GPT-5.6", description: "Leaving on December 23" },
];

/**
 * The model button: the effort, which reads "Thinking effort" while its panel is open. The panel,
 * just outside the box, its right edge on the button's, is the model's name over a three-stop slider; the name opens the
 * list of models in its place.
 */
export function ModelPicker({
  effort,
  onEffortChange,
  side,
  className,
  ...props
}: Omit<ComponentProps<typeof PopoverTrigger>, "children"> & {
  effort: number;
  onEffortChange: (effort: number) => void;
  side: "top" | "bottom";
}) {
  const view = useEditorView();
  const [open, onOpenChange] = useState(false);
  const [model, setModel] = useState("gpt-6.2");
  const [list, setList] = useState(false);
  const change = (next: boolean) => {
    onOpenChange(next);
    if (!next) setList(false);
  };
  return (
    <Popover open={open} onOpenChange={change}>
      <EditorTooltip label="Thinking effort" keys={["⌃", "⇧", "M"]} side="bottom" className="chatgpt-hint">
        <PopoverTrigger
          data-slot="chatgpt-composer-model"
          aria-label="Select ChatGPT model"
          className={cn(
            `ml-auto inline-flex h-9 flex-none items-center gap-1.5 rounded-full px-3 @max-[400px]:hidden text-foreground/68 text-[16px] leading-[26px] ${RING} ${HOVER} ${OPEN}`,
            className,
          )}
          {...props}
        >
          {open ? "Thinking effort" : efforts[effort]?.label}
        </PopoverTrigger>
      </EditorTooltip>
      <EditorPopoverContent
        side={side}
        align="end"
        sideOffset={8}
        collisionPadding={8}
        // The text keeps the caret when it closes, as in the app: not the button that opened it.
        finalFocus={() => view?.dom ?? true}
        aria-label="Thinking effort"
        className="cn-chatgpt-composer-editor-popover-content block w-[254px] origin-(--transform-origin) animate-none! gap-0 rounded-2xl bg-muted/32 p-0 font-sans text-foreground text-[length:inherit] shadow-[0_0_0_1px_--alpha(var(--foreground)/1.5%),_0_2px_8px_--alpha(var(--foreground)/1.5%),_0_4px_80px_8px_--alpha(var(--foreground)/1%)] ring-0 outline-none backdrop-blur-xl"
      >
        {list ? (
          <ModelList
            options={MODELS}
            value={model}
            onValueChange={(next) => {
              setModel(next);
              change(false);
            }}
            className="cn-chatgpt-composer-model-list p-1 text-[14px] leading-5 [&_[data-slot=model-menu-option-description]]:text-muted-foreground [&_[data-slot=model-menu-option-description]]:leading-[14px]"
            itemClassName={`min-h-9 rounded-xl px-2.5 py-1.5 ${RING} ${HOVER}`}
          />
        ) : (
          <EffortSlider effort={effort} onEffortChange={onEffortChange} onOpenList={() => setList(true)} />
        )}
      </EditorPopoverContent>
    </Popover>
  );
}

/** The effort's name, which opens the models, over a three-stop slider. */
function EffortSlider({ effort, onEffortChange, onOpenList }: { effort: number; onEffortChange: (effort: number) => void; onOpenList: () => void }) {
  return (
    <div className="px-1 pt-[5px] pb-2">
      <div className="flex justify-center">
        <button
          type="button"
          aria-label="Select model"
          onClick={onOpenList}
          className={`flex h-[35px] items-center gap-1 rounded-lg px-1 font-medium text-[16px] ${RING} ${HOVER}`}
        >
          {efforts[effort]?.label}
          <EditorIcons.chevronRight aria-hidden className="size-[9px] cn-chatgpt-composer-effort-slider-icon text-muted-foreground" />
        </button>
      </div>
      <Slider.Root
        value={effort}
        onValueChange={(value) => onEffortChange(Number(value))}
        min={0}
        max={efforts.length - 1}
        step={1}
        thumbAlignment="edge"
        className="mt-1 px-1.5 py-0.5"
      >
        <Slider.Control className="relative flex h-7 w-full touch-none items-center">
          <Slider.Track className="relative h-6 w-full overflow-hidden rounded-xl bg-foreground/10 shadow-[inset_0_0_0_0.5px_--alpha(var(--foreground)/10.5%)] dark:shadow-[inset_0_0_0_0.5px_transparent]">
            <Slider.Indicator className="bg-blue-500" />
            {efforts.map((e, i) => (
              <span
                key={e.label}
                aria-hidden
                className={`absolute top-1/2 size-1 -translate-1/2 rounded-full ${i <= effort ? "bg-white/30" : "bg-muted-foreground/50"}`}
                style={{ left: `calc(14px + (100% - 28px) * ${i / (efforts.length - 1)})` }}
              />
            ))}
          </Slider.Track>
          <Slider.Thumb
            aria-label="Thinking effort"
            getAriaValueText={(_, value) => `${efforts[value]?.label}, ${value + 1} of ${efforts.length}`}
            className="size-7 rounded-full border-[0.5px] border-muted-foreground/32.5 bg-white shadow-[0_0_2px_--alpha(var(--foreground)/10.5%)] dark:shadow-[0_0_2px_var(--popover)] outline-none has-focus-visible:ring-2 has-focus-visible:ring-blue-500"
          />
        </Slider.Control>
      </Slider.Root>
    </div>
  );
}

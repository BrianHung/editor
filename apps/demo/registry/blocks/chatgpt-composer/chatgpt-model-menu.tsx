import { Popover } from "@base-ui/react/popover";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Slider } from "@base-ui/react/slider";
import { usePortalContainer } from "@editor-components/react";
import { useEffect, useRef, useState } from "react";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { efforts } from "./chatgpt-menus";
import { HOVER, Hint, OPEN, RING } from "./chatgpt-ui";

const MODELS = [
  { id: "gpt-6.2", label: "GPT-6.2" },
  { id: "gpt-6", label: "GPT-6" },
  { id: "gpt-5.6", label: "GPT-5.6", note: "Leaving on December 23" },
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
  finalFocus,
}: {
  effort: number;
  onEffortChange: (effort: number) => void;
  side: "top" | "bottom";
  finalFocus: () => HTMLElement | boolean;
}) {
  const container = usePortalContainer();
  const [open, onOpenChange] = useState(false);
  const [model, setModel] = useState("gpt-6.2");
  const [list, setList] = useState(false);
  const change = (next: boolean) => {
    onOpenChange(next);
    if (!next) setList(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Hint label="Thinking effort" keys="⌃⇧M">
        <Popover.Trigger
          aria-label="Select ChatGPT model"
          className={`ml-auto inline-flex h-9 flex-none items-center gap-1.5 rounded-full px-3 @max-[400px]:hidden text-(--chatgpt-model-foreground) text-[16px] leading-[26px] ${RING} ${HOVER} ${OPEN}`}
        >
          {open ? "Thinking effort" : efforts[effort]?.label}
        </Popover.Trigger>
      </Hint>
      <Popover.Portal container={container}>
        <Popover.Positioner side={side} align="end" sideOffset={8} collisionPadding={8} className="z-50">
          <Popover.Popup
            finalFocus={finalFocus}
            aria-label="Thinking effort"
            className="w-[254px] origin-(--transform-origin) rounded-2xl bg-(--chatgpt-panel-background) font-editor text-(--editor-foreground) shadow-(--chatgpt-panel-shadow) outline-none backdrop-blur-xl"
          >
            {list ? (
              <ModelList
                model={model}
                onModelChange={(next) => {
                  setModel(next);
                  change(false);
                }}
              />
            ) : (
              <EffortSlider effort={effort} onEffortChange={onEffortChange} onOpenList={() => setList(true)} />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The models, the current one checked; the list opens on it, for the arrows to move from. */
function ModelList({ model, onModelChange }: { model: string; onModelChange: (model: string) => void }) {
  const models = useRef<HTMLDivElement>(null);
  useEffect(() => {
    models.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, []);
  return (
    <RadioGroup
      ref={models}
      aria-label="Model"
      value={model}
      onValueChange={(value) => onModelChange(String(value))}
      className="flex flex-col p-1 text-[14px] leading-5"
    >
      {MODELS.map((m) => (
        <Radio.Root key={m.id} value={m.id} className={`flex min-h-9 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left ${RING} ${HOVER}`}>
          <span className="flex min-w-0 flex-1 flex-col">
            {m.label}
            {m.note && <span className="text-(--editor-muted) text-[13px] leading-[14px]">{m.note}</span>}
          </span>
          <Radio.Indicator className="flex size-4 items-center justify-center">
            <SFCheckmark size={14} />
          </Radio.Indicator>
        </Radio.Root>
      ))}
    </RadioGroup>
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
          <SFChevronRight aria-hidden size={9} className="text-(--editor-muted)" />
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
          <Slider.Track className="relative h-6 w-full overflow-hidden rounded-xl bg-[light-dark(rgb(13_13_13/0.1),rgb(237_237_237/0.1))] shadow-[inset_0_0_0_0.5px_light-dark(rgb(0_0_0/0.1),transparent)]">
            <Slider.Indicator className="bg-[#0285ff]" />
            {efforts.map((e, i) => (
              <span
                key={e.label}
                aria-hidden
                className={`absolute top-1/2 size-1 -translate-1/2 rounded-full ${i <= effort ? "bg-white/30" : "bg-[light-dark(rgb(143_143_143/0.5),rgb(175_175_175/0.5))]"}`}
                style={{ left: `calc(14px + (100% - 28px) * ${i / (efforts.length - 1)})` }}
              />
            ))}
          </Slider.Track>
          <Slider.Thumb
            aria-label="Thinking effort"
            getAriaValueText={(_, value) => `${efforts[value]?.label}, ${value + 1} of ${efforts.length}`}
            className="size-7 rounded-full border-[0.5px] border-[light-dark(rgb(0_0_0/0.15),rgb(255_255_255/0.2))] bg-white shadow-[0_0_2px_rgb(0_0_0/0.1)] outline-none has-focus-visible:ring-2 has-focus-visible:ring-[#0285ff]"
          />
        </Slider.Control>
      </Slider.Root>
    </div>
  );
}

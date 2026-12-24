// claude's copy of registry/blocks/claude-composer/claude-model-menu.tsx, written by `npm run build:styles` from it and registry/styles/claude.ts: edit those.
import { type ComponentProps, createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { SFBolt } from "sf-symbols-lib/monochrome/SFBolt";
import { SFForward } from "sf-symbols-lib/monochrome/SFForward";
import { SFHandRaised } from "sf-symbols-lib/monochrome/SFHandRaised";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/registry/styles/claude/editor-menu";
import { cn } from "@/lib/utils";
import { BUTTON, MUTED, TEXT, TIP } from "@/registry/styles/claude/claude-ui";
import { ModelMenuItems, type ModelOption } from "@/registry/styles/claude/model-menu";
import { EditorTooltip } from "@/registry/styles/claude/editor-tooltip";

/** The current choice's check: blue, at the row's end, white on the keys' fill. */
const CHECKED =
  "cn-claude-composer-checked [&_[data-slot=editor-menu-check]_svg]:size-5 [&_[data-slot=editor-menu-check]_svg]:text-primary focus-visible:[&_[data-slot=editor-menu-check]_svg]:text-inherit";
/** A choice's title over its description, which wraps. */
const CHOICE = `${CHECKED} min-h-[46px] items-start pt-1 pb-[5px]`;

/** A small rounded label beside a choice: "Recommended", or a cost in amber. */
function Pill({ children, warn }: { children: ReactNode; warn?: boolean | undefined }) {
  return (
    <span
      className={cn(
        "flex h-[18px] items-center gap-1 rounded-[9px] px-1.5 text-[11px] leading-[14px]",
        warn
          ? "bg-[color:rgb(251_179_21_/_0.08)] text-[color:#e49c06]"
          : "cn-claude-composer-pill bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.05))] text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

const MODELS: ModelOption[] = [
  { id: "fable", label: "Fable 5.2", description: "For your toughest challenges" },
  { id: "opus", label: "Opus 5.5", description: "For complex work and everyday tasks" },
  { id: "sonnet", label: "Sonnet 5.5", description: "Most efficient for simpler tasks" },
  { id: "haiku", label: "Haiku 5.5", description: "Fastest for quick answers" },
];
const EFFORTS: ModelOption[] = [
  { id: "Low", label: "Low" },
  { id: "Medium", label: "Medium", aside: <Pill>Recommended</Pill> },
  { id: "High", label: "High" },
  { id: "Extra", label: "Extra" },
  {
    id: "Max",
    label: "Max",
    aside: (
      <Pill warn>
        <SFBolt size={10} />
        4× or more usage
      </Pill>
    ),
  },
];

interface ModelChoice {
  model: string;
  setModel: (model: string) => void;
  effort: string;
  setEffort: (effort: string) => void;
}

const ModelChoice = createContext<ModelChoice | null>(null);

/** One model and effort for every `ModelMenu` inside: the one under the box, and the one a phone moves into it. */
export function ModelChoiceProvider({ children }: { children: ReactNode }) {
  const [model, setModel] = useState("opus");
  const [effort, setEffort] = useState("High");
  const value = useMemo(() => ({ model, setModel, effort, setEffort }), [model, effort]);
  return <ModelChoice.Provider value={value}>{children}</ModelChoice.Provider>;
}

/** The model and its effort, under the box: a menu of models with their descriptions, effort in a submenu. */
export function ModelMenu({
  size = "large",
  side = "bottom",
  className,
  ...props
}: Omit<ComponentProps<typeof EditorMenuTrigger>, "children"> & { size?: "small" | "large" | undefined; side?: "top" | "bottom" | undefined }) {
  const shared = useContext(ModelChoice);
  const [ownModel, setOwnModel] = useState("opus");
  const [ownEffort, setOwnEffort] = useState("High");
  const { model, setModel, effort, setEffort } = shared ?? { model: ownModel, setModel: setOwnModel, effort: ownEffort, setEffort: setOwnEffort };
  const label = MODELS.find((m) => m.id === model)?.label ?? model;
  const button =
    size === "large"
      ? `${BUTTON} h-7 gap-1.5 rounded-[8px] px-2.5 text-[14px] leading-5`
      : `${BUTTON} h-6 gap-1.5 rounded-[6px] px-2 text-[13px] leading-[19px]`;
  return (
    <EditorMenu>
      <EditorMenuTrigger data-slot="claude-composer-model" aria-label={`Model: ${label} ${effort}`} className={cn(button, className)} {...props}>
        {label} <span className={MUTED}>{effort}</span>
      </EditorMenuTrigger>
      <EditorMenuContent side={side} align="end" className="w-[305px]">
        <ModelMenuItems options={MODELS} value={model} onValueChange={setModel} itemClassName={CHOICE} />
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger>
            <span className="flex items-center">
              Effort
              <span className="cn-claude-composer-model-menu ml-auto text-[13px] text-muted-foreground leading-[17px]">{effort}</span>
            </span>
          </EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-80">
            <p className="cn-claude-composer-model-menu-menu-muted px-2.5 py-1 text-[13px] text-muted-foreground leading-[17px]">
              Higher effort means more thorough responses, but takes longer and uses your limits faster.
            </p>
            <ModelMenuItems options={EFFORTS} value={effort} onValueChange={setEffort} itemClassName={CHECKED} />
          </EditorMenuContent>
        </EditorSubmenu>
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger>More models</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-60">
            {["Opus 4.5", "Sonnet 4.5", "Haiku 4.5"].map((m) => (
              <EditorMenuItem key={m}>{m}</EditorMenuItem>
            ))}
          </EditorMenuContent>
        </EditorSubmenu>
      </EditorMenuContent>
    </EditorMenu>
  );
}

const MODES = [
  { id: "Manual", label: "Manual", description: "Claude asks before using new tools or opening new sites.", Icon: SFHandRaised },
  { id: "Auto", label: "Auto", description: "Claude runs on its own and pauses to ask if anything looks unsafe.", Icon: SFForward },
] as const;

/**
 * How much Claude does on its own: its tooltip says what the current mode means. Under a new chat's
 * box narrower than 480px (the scene's `claude-box` container), it shows the mode's icon alone, as Claude does.
 */
export function PermissionMenu({
  size = "large",
  side = "bottom",
  className,
  ...props
}: Omit<ComponentProps<typeof EditorMenuTrigger>, "children"> & { size?: "small" | "large" | undefined; side?: "top" | "bottom" | undefined }) {
  const [mode, setMode] = useState("Auto");
  const current = MODES.find((m) => m.id === mode) ?? MODES[1];
  const button =
    size === "large"
      ? `${BUTTON} h-7 rounded-[8px] px-2.5 text-[14px] leading-5 @max-[480px]/claude-box:px-[5px]`
      : `${BUTTON} h-6 rounded-[6px] px-2 text-[13px] leading-[19px]`;
  return (
    <EditorMenu>
      <EditorTooltip label={current.description} side="bottom" className={TIP}>
        <EditorMenuTrigger data-slot="claude-composer-permission" aria-label={`Permission mode: ${mode}`} className={cn(button, className)} {...props}>
          {size === "large" && <current.Icon aria-hidden size={16} className="hidden size-5 @max-[480px]/claude-box:block" />}
          <span className={size === "large" ? "@max-[480px]/claude-box:hidden" : undefined}>{mode}</span>
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent side={side} align="end" className="w-72">
        <EditorMenuGroup>
          <EditorMenuLabel className="pt-1 font-[435] text-[13px] leading-[17px]">Permission mode</EditorMenuLabel>
          <ModelMenuItems
            options={MODES}
            value={mode}
            onValueChange={setMode}
            itemClassName={`${CHOICE} [&_[data-slot=model-menu-option-description]]:max-w-[216px]`}
          />
        </EditorMenuGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** Under a conversation's box: the note on the left, the model and mode on the right. */
export function ClaudeTools({ className, ...props }: Omit<ComponentProps<"div">, "children">) {
  return (
    <div
      data-slot="claude-composer-tools"
      className={cn(`flex items-center gap-1 px-[7px] font-[435] text-[13px] leading-[19px] ${TEXT}`, className)}
      {...props}
    >
      {/* Too narrow for the note, it goes, as it does in Claude's narrow view. */}
      <span
        className="flex-1 font-normal text-[13px] leading-[17px] @max-[560px]:hidden"
        style={{ color: "light-dark(rgb(0 0 0 / 0.467), rgb(255 255 255 / 0.4))" }}
      >
        Claude is AI and can make mistakes.
      </span>
      <span className="ml-auto flex items-center gap-1 whitespace-nowrap">
        <ModelMenu size="small" side="top" />
        <PermissionMenu size="small" side="top" />
      </span>
    </div>
  );
}

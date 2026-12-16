import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { SFBolt } from "sf-symbols-lib/monochrome/SFBolt";
import { SFForward } from "sf-symbols-lib/monochrome/SFForward";
import { SFHandRaised } from "sf-symbols-lib/monochrome/SFHandRaised";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";
import { cn } from "@/lib/utils";
import { BUTTON, MUTED, TEXT, Tip } from "./claude-ui";

/** The current choice's check: blue, at the row's end, white on the keys' fill. */
const CHECKED =
  "[&_[data-slot=editor-menu-check]_svg]:size-5 [&_[data-slot=editor-menu-check]_svg]:text-(--editor-accent) focus-visible:[&_[data-slot=editor-menu-check]_svg]:text-inherit";
/** A choice's title over its description, which wraps. */
const CHOICE = `${CHECKED} min-h-[46px] items-start pt-1 pb-[5px]`;

function Choice({ title, description, aside }: { title: ReactNode; description?: ReactNode | undefined; aside?: ReactNode | undefined }) {
  return (
    <span className="flex flex-col whitespace-normal">
      <span className="flex items-center gap-2">
        {title}
        {aside}
      </span>
      {description && (
        <span className="text-[13px] text-editor-menu-muted leading-[17px] group-data-highlighted/item:focus-visible:text-inherit">{description}</span>
      )}
    </span>
  );
}

/** A small rounded label beside a choice: "Recommended", or a cost in amber. */
function Pill({ children, warn }: { children: ReactNode; warn?: boolean | undefined }) {
  return (
    <span
      className={cn(
        "flex h-[18px] items-center gap-1 rounded-[9px] px-1.5 text-[11px] leading-[14px]",
        warn ? "bg-(--claude-amber-background) text-(--claude-amber)" : "bg-(--claude-pill-background) text-editor-menu-muted",
      )}
    >
      {children}
    </span>
  );
}

const MODELS = [
  { id: "fable", label: "Fable 5.2", description: "For your toughest challenges" },
  { id: "opus", label: "Opus 5.5", description: "For complex work and everyday tasks" },
  { id: "sonnet", label: "Sonnet 5.5", description: "Most efficient for simpler tasks" },
  { id: "haiku", label: "Haiku 5.5", description: "Fastest for quick answers" },
];
const EFFORTS = ["Low", "Medium", "High", "Extra", "Max"];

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
export function ModelMenu({ size = "large", side = "bottom" }: { size?: "small" | "large" | undefined; side?: "top" | "bottom" | undefined }) {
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
      <EditorMenuTrigger aria-label={`Model: ${label} ${effort}`} className={button}>
        {label} <span style={{ color: MUTED }}>{effort}</span>
      </EditorMenuTrigger>
      <EditorMenuContent side={side} align="end" className="w-[305px]">
        <EditorMenuRadioGroup value={model} onValueChange={(v) => setModel(String(v))}>
          {MODELS.map((m) => (
            <EditorMenuRadioItem key={m.id} value={m.id} className={CHOICE}>
              <Choice title={m.label} description={m.description} />
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger>
            <span className="flex items-center">
              Effort
              <span className="ml-auto text-[13px] text-editor-menu-muted leading-[17px]">{effort}</span>
            </span>
          </EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="end" sideOffset={2} className="w-80">
            <p className="px-2.5 py-1 text-[13px] text-editor-menu-muted leading-[17px]">
              Higher effort means more thorough responses, but takes longer and uses your limits faster.
            </p>
            <EditorMenuRadioGroup value={effort} onValueChange={(v) => setEffort(String(v))}>
              {EFFORTS.map((e) => (
                <EditorMenuRadioItem key={e} value={e} className={CHECKED}>
                  <span className="flex items-center gap-2">
                    {e}
                    {e === "Medium" && <Pill>Recommended</Pill>}
                    {e === "Max" && (
                      <Pill warn>
                        <SFBolt size={10} />
                        4× or more usage
                      </Pill>
                    )}
                  </span>
                </EditorMenuRadioItem>
              ))}
            </EditorMenuRadioGroup>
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
  { id: "Manual", description: "Claude asks before using new tools or opening new sites.", Icon: SFHandRaised },
  { id: "Auto", description: "Claude runs on its own and pauses to ask if anything looks unsafe.", Icon: SFForward },
] as const;

/**
 * How much Claude does on its own: its tooltip says what the current mode means. Under a new chat's
 * box narrower than 480px (the scene's `claude-box` container), it shows the mode's icon alone, as Claude does.
 */
export function PermissionMenu({ size = "large", side = "bottom" }: { size?: "small" | "large" | undefined; side?: "top" | "bottom" | undefined }) {
  const [mode, setMode] = useState("Auto");
  const current = MODES.find((m) => m.id === mode) ?? MODES[1];
  const button =
    size === "large"
      ? `${BUTTON} h-7 rounded-[8px] px-2.5 text-[14px] leading-5 @max-[480px]/claude-box:px-[5px]`
      : `${BUTTON} h-6 rounded-[6px] px-2 text-[13px] leading-[19px]`;
  return (
    <EditorMenu>
      <Tip label={current.description}>
        <EditorMenuTrigger aria-label={`Permission mode: ${mode}`} className={button}>
          {size === "large" && <current.Icon aria-hidden size={16} className="hidden size-5 @max-[480px]/claude-box:block" />}
          <span className={size === "large" ? "@max-[480px]/claude-box:hidden" : undefined}>{mode}</span>
        </EditorMenuTrigger>
      </Tip>
      <EditorMenuContent side={side} align="end" className="w-72">
        <EditorMenuGroup>
          <EditorMenuLabel className="pt-1 font-[435] text-[13px] leading-[17px]">Permission mode</EditorMenuLabel>
          <EditorMenuRadioGroup value={mode} onValueChange={(v) => setMode(String(v))}>
            {MODES.map((m) => (
              <EditorMenuRadioItem key={m.id} value={m.id} className={CHOICE}>
                <Choice title={m.id} description={<span className="block max-w-[216px]">{m.description}</span>} />
              </EditorMenuRadioItem>
            ))}
          </EditorMenuRadioGroup>
        </EditorMenuGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** Under a conversation's box: the note on the left, the model and mode on the right. */
export function ClaudeTools() {
  return (
    <div className="flex items-center gap-1 px-[7px] font-[435] text-[13px] leading-[19px]" style={{ color: TEXT }}>
      {/* Too narrow for the note, it goes, as it does in Claude's narrow view. */}
      <span className="flex-1 font-normal text-[13px] leading-[17px] @max-[560px]:hidden" style={{ color: "var(--claude-faint)" }}>
        Claude is AI and can make mistakes.
      </span>
      <span className="ml-auto flex items-center gap-1 whitespace-nowrap">
        <ModelMenu size="small" side="top" />
        <PermissionMenu size="small" side="top" />
      </span>
    </div>
  );
}

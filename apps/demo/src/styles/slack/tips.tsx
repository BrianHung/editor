import { Tooltip } from "@base-ui/react/tooltip";
import { usePortalContainer } from "@editor-components/react";
import { createContext, type ReactElement, type ReactNode, useContext, useState } from "react";

/** What a button's tooltip says: its name, the keys that do the same (`["⌘", "Shift", "X"]`), a line under it. */
export interface Tip {
  label: string;
  keys?: string[];
  note?: string;
  /** Lined up with the button's center, or its right edge (the send button, at the box's). */
  align?: "center" | "end";
}

const Handle = createContext<Tooltip.Handle<Tip> | null>(null);

/**
 * Slack's tooltips: one popup that moves between the box's buttons, its name over the keys, each
 * key in a chip. Styled by the --editor-tooltip-* tokens. Wrap the buttons; `WithTip` gives one its tip.
 */
export function Tips({ children }: { children: ReactNode }) {
  const [handle] = useState(() => Tooltip.createHandle<Tip>());
  const container = usePortalContainer();
  return (
    <Handle.Provider value={handle}>
      <Tooltip.Provider delay={500} closeDelay={0}>
        {children}
        <Tooltip.Root handle={handle}>
          {({ payload }) =>
            payload && (
              <Tooltip.Portal container={container}>
                <Tooltip.Positioner side="top" align={payload.align ?? "center"} sideOffset={15} collisionPadding={8} className="z-50">
                  <Tooltip.Popup
                    role="tooltip"
                    className="flex flex-col items-center rounded-(--editor-tooltip-radius) bg-(--editor-tooltip-background) px-3 py-2 font-bold font-editor text-[13px] text-(--editor-tooltip-foreground) leading-[16.25px] outline-none transition-opacity duration-(--editor-tooltip-duration) ease-(--editor-tooltip-easing) [filter:drop-shadow(0_0_1px_var(--editor-tooltip-outline))] data-starting-style:opacity-0 motion-reduce:transition-none"
                  >
                    {payload.label}
                    {payload.note && <span className="font-normal text-(--editor-tooltip-muted)">{payload.note}</span>}
                    {payload.keys && (
                      <span className="mt-1 flex gap-1">
                        {payload.keys.map((key) => (
                          <kbd
                            key={key}
                            className="mx-1 mb-1 flex h-5 min-w-5 items-center justify-center rounded-[4px] bg-(--editor-tooltip-key-background) px-1 font-editor font-normal text-[13px] leading-[13px]"
                          >
                            {key}
                          </kbd>
                        ))}
                      </span>
                    )}
                    <Tooltip.Arrow className="data-[side=top]:-bottom-1.5 size-[9px] rotate-45 bg-(--editor-tooltip-background)" />
                  </Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            )
          }
        </Tooltip.Root>
      </Tooltip.Provider>
    </Handle.Provider>
  );
}

/** `button` with its tooltip: hovering or focusing it shows `tip`. */
export function WithTip({ tip, disabled, children }: { tip: Tip; disabled?: boolean; children: ReactElement }) {
  const handle = useContext(Handle);
  if (!handle) return children;
  return <Tooltip.Trigger handle={handle} payload={tip} disabled={disabled} render={children} />;
}

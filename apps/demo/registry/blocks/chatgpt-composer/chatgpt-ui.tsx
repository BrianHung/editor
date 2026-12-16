import { Tooltip } from "@base-ui/react/tooltip";
import { usePortalContainer } from "@editor-components/react";
import type { ReactElement } from "react";

/** A button's fill under the pointer, its focus ring, and its fill while its popup is open. */
export const HOVER = "hover:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";
export const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff]";
export const OPEN = "data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";

/** A button's name and its keys, under it, in the app's dark capsule. */
export function Hint({ label, keys, children }: { label: string; keys: string; children: ReactElement }) {
  const container = usePortalContainer();
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal container={container}>
        <Tooltip.Positioner side="bottom" sideOffset={6} className="z-50">
          <Tooltip.Popup className="flex items-center gap-2 rounded-2xl bg-[light-dark(#0d0d0d,#212121)] px-3 py-[5px] font-semibold text-[14px] text-[light-dark(#fff,#ededed)] leading-[18px] shadow-[0_8px_18px_rgb(15_23_42/0.2)]">
            {label}
            <kbd className="flex h-[18px] items-center rounded-lg bg-[light-dark(rgb(255_255_255/0.25),rgb(237_237_237/0.25))] px-1.5 font-sans font-semibold tracking-[-0.15px]">
              {keys}
            </kbd>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

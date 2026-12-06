import type { Palette } from "@editor-components/extensions/color";
import { palette as registryPalette } from "@/components/ui/color-palette";

/** Slack's text colors and backgrounds: the registry's nine, as Slack offers no palette of its own to match. */
export const palette: Palette = registryPalette;

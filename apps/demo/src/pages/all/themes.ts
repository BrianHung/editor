// shadcn/ui's base colors, and accents from its themes page over them.
export type Vars = Record<string, string>;

/** A Tailwind gray scale's shades that shadcn's base colors use, by step. */
type Scale = Record<50 | 100 | 200 | 400 | 500 | 800 | 900 | 950, string>;

/**
 * A base color from its gray scale, step for step as shadcn's (ui.shadcn.com/r/colors/<name>.json,
 * cssVars), so every base sets every variable to a color.
 */
function base(scale: Scale): { light: Vars; dark: Vars } {
  return {
    light: {
      background: "oklch(1 0 0)",
      foreground: scale[950],
      card: "oklch(1 0 0)",
      "card-foreground": scale[950],
      popover: "oklch(1 0 0)",
      "popover-foreground": scale[950],
      primary: scale[900],
      "primary-foreground": scale[50],
      secondary: scale[100],
      "secondary-foreground": scale[900],
      muted: scale[100],
      "muted-foreground": scale[500],
      accent: scale[100],
      "accent-foreground": scale[900],
      destructive: "oklch(0.577 0.245 27.325)",
      border: scale[200],
      input: scale[200],
      ring: scale[400],
    },
    dark: {
      background: scale[950],
      foreground: scale[50],
      card: scale[900],
      "card-foreground": scale[50],
      popover: scale[900],
      "popover-foreground": scale[50],
      primary: scale[200],
      "primary-foreground": scale[900],
      secondary: scale[800],
      "secondary-foreground": scale[50],
      muted: scale[800],
      "muted-foreground": scale[400],
      accent: scale[800],
      "accent-foreground": scale[50],
      destructive: "oklch(0.704 0.191 22.216)",
      border: "oklch(1 0 0 / 10%)",
      input: "oklch(1 0 0 / 15%)",
      ring: scale[500],
    },
  };
}

// Tailwind's gray scales, as shadcn's base colors take them.
export const BASES: Record<string, { light: Vars; dark: Vars }> = {
  neutral: base({
    50: "oklch(0.985 0 0)",
    100: "oklch(0.97 0 0)",
    200: "oklch(0.922 0 0)",
    400: "oklch(0.708 0 0)",
    500: "oklch(0.556 0 0)",
    800: "oklch(0.269 0 0)",
    900: "oklch(0.205 0 0)",
    950: "oklch(0.145 0 0)",
  }),
  stone: base({
    50: "oklch(0.985 0.001 106.423)",
    100: "oklch(0.97 0.001 106.424)",
    200: "oklch(0.923 0.003 48.717)",
    400: "oklch(0.709 0.01 56.259)",
    500: "oklch(0.553 0.013 58.071)",
    800: "oklch(0.268 0.007 34.298)",
    900: "oklch(0.216 0.006 56.043)",
    950: "oklch(0.147 0.004 49.25)",
  }),
  zinc: base({
    50: "oklch(0.985 0 0)",
    100: "oklch(0.967 0.001 286.375)",
    200: "oklch(0.92 0.004 286.32)",
    400: "oklch(0.705 0.015 286.067)",
    500: "oklch(0.552 0.016 285.938)",
    800: "oklch(0.274 0.006 286.033)",
    900: "oklch(0.21 0.006 285.885)",
    950: "oklch(0.141 0.005 285.823)",
  }),
  gray: base({
    50: "oklch(0.985 0.002 247.839)",
    100: "oklch(0.967 0.003 264.542)",
    200: "oklch(0.928 0.006 264.531)",
    400: "oklch(0.707 0.022 261.325)",
    500: "oklch(0.551 0.027 264.364)",
    800: "oklch(0.278 0.033 256.848)",
    900: "oklch(0.21 0.034 264.665)",
    950: "oklch(0.13 0.028 261.692)",
  }),
  slate: base({
    50: "oklch(0.984 0.003 247.858)",
    100: "oklch(0.968 0.007 247.896)",
    200: "oklch(0.929 0.013 255.508)",
    400: "oklch(0.704 0.04 256.788)",
    500: "oklch(0.554 0.046 257.417)",
    800: "oklch(0.279 0.041 260.031)",
    900: "oklch(0.208 0.042 265.755)",
    950: "oklch(0.129 0.042 264.695)",
  }),
};

/** The colored themes: shadcn's primary and ring over a base color. */
export const ACCENTS: Record<string, { light: Vars; dark: Vars }> = {
  none: { light: {}, dark: {} },
  blue: {
    light: { primary: "oklch(0.488 0.243 264.376)", "primary-foreground": "oklch(0.97 0.014 254.604)", ring: "oklch(0.708 0 0)" },
    dark: { primary: "oklch(0.42 0.18 266)", "primary-foreground": "oklch(0.97 0.014 254.604)", ring: "oklch(0.556 0 0)" },
  },
  violet: {
    light: { primary: "oklch(0.541 0.281 293.009)", "primary-foreground": "oklch(0.969 0.016 293.756)", ring: "oklch(0.702 0.183 293.541)" },
    dark: { primary: "oklch(0.606 0.25 292.717)", "primary-foreground": "oklch(0.969 0.016 293.756)", ring: "oklch(0.541 0.281 293.009)" },
  },
  rose: {
    light: { primary: "oklch(0.586 0.253 17.585)", "primary-foreground": "oklch(0.969 0.015 12.422)", ring: "oklch(0.712 0.194 13.428)" },
    dark: { primary: "oklch(0.645 0.246 16.439)", "primary-foreground": "oklch(0.969 0.015 12.422)", ring: "oklch(0.645 0.246 16.439)" },
  },
};

export const RADII = ["0rem", "0.5rem", "0.625rem", "1rem"] as const;

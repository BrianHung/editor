// linear's copy of registry/user-avatar.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export interface UserAvatarProps extends Omit<ComponentProps<typeof Avatar>, "color" | "size"> {
  name: string;
  /** Width and height, in pixels. */
  size: number;
  /** The fill behind the initials, which are white on it. Default `--muted-foreground`. */
  color?: string | undefined;
  /** Default a circle. */
  radius?: string | undefined;
  /** Default 40% of `size`. */
  fontSize?: number | undefined;
}

/**
 * Someone's initials on a quiet circle, or a colored one, for a comment, a message or a mention list without pictures:
 * your `Avatar` and its fallback. The size and color are the person's, so they go in `style`.
 */
export function UserAvatar({ name, size, color, radius = "9999px", fontSize, className, style, ...props }: UserAvatarProps) {
  const initials = name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <Avatar
      aria-hidden
      data-slot="user-avatar"
      className={cn("size-auto rounded-none after:hidden", className)}
      style={{ width: size, height: size, borderRadius: radius, ...style }}
      {...props}
    >
      <AvatarFallback
        className={cn("rounded-[inherit] font-semibold", color ? "text-white" : "bg-primary dark:bg-primary/89 text-popover dark:text-popover-foreground cn-user-avatar-fallback")}
        style={{ fontSize: fontSize ?? Math.round(size * 0.4), background: color }}
      >
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}

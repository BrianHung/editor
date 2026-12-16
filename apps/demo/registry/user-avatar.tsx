export interface UserAvatarProps {
  name: string;
  /** Width and height, in pixels. */
  size: number;
  /** The fill behind the initials. */
  color: string;
  /** Default a circle. */
  radius?: string | undefined;
  /** Default 40% of `size`. */
  fontSize?: number | undefined;
}

/** Someone's initials on a colored tile, for a comment, a message or a mention list without pictures. */
export function UserAvatar({ name, size, color, radius = "9999px", fontSize }: UserAvatarProps) {
  const initials = name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden
      className="flex shrink-0 select-none items-center justify-center font-semibold text-white"
      style={{ width: size, height: size, borderRadius: radius, fontSize: fontSize ?? Math.round(size * 0.4), background: color }}
    >
      {initials}
    </span>
  );
}

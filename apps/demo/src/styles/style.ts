import type { SentMessage } from "@editor-components/composer";
import type { ComponentType, ReactNode } from "react";
import type { MentionSection } from "@/components/ui/mention-menu";

export type StyleId = "notion" | "linear" | "slack" | "claude" | "chatgpt";

/** A chat app's two pages: a new chat with its greeting, and a conversation in progress. */
export type SceneView = "home" | "chat";

export interface Style {
  id: StyleId;
  label: string;
  /** The registry block the scene shows, as `npx shadcn add` names it. */
  block: "notion-page" | "linear-issue" | "slack-composer" | "chatgpt-composer" | "claude-composer";
  Scene: ComponentType<{ view?: SceneView | undefined }>;
  /** The product's message box, from its block; `MessageComposer` when unset. */
  Composer?: ComponentType<StyleComposerProps> | undefined;
  /** What its `@` menu lists, under its headings: users and issues, people and pages. People alone when unset. */
  mentions?: MentionSection[] | undefined;
  /** What its message box says while empty. "How can I help you today?" when unset. */
  placeholder?: string | undefined;
  /** The scene also has a conversation view, beside its new-chat page. */
  chat?: boolean | undefined;
  /**
   * How long the pointer rests on a button before its hint shows, in ms, and which side it shows on,
   * as measured in the product; the next button's then shows at once.
   */
  tooltip: { delay: number; side?: "top" | "bottom" | undefined };
  /** The product's own page colors, light and dark, for a surface shown alone. */
  surface: { background: string; color: string };
}

/** What a style's message box takes. */
export interface StyleComposerProps {
  placeholder?: string | undefined;
  /** Gets the message: its text, and its document for showing it with its marks and mentions. */
  onSend: (message: SentMessage) => void;
  /** Menus: `<MentionMenu sections={…} />`. */
  children?: ReactNode | undefined;
}

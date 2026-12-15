import type { Palette } from "@editor-components/extensions/color";
import type { Message } from "@editor-components/composer";
import type { ComponentType, ReactNode } from "react";
import type { MentionSection } from "@/components/ui/mention-menu";

export type StyleId = "notion" | "linear" | "slack" | "claude" | "chatgpt";

/** A chat app's two pages: a new chat with its greeting, and a conversation in progress. */
export type SceneView = "home" | "chat";

export interface Style {
  id: StyleId;
  label: string;
  /** The registry item the scene is built on. */
  item: "page-editor" | "message-composer";
  Scene: ComponentType<{ view?: SceneView }>;
  /** The product's message box, composed from the registry's parts; `MessageComposer` when unset. */
  Composer?: ComponentType<StyleComposerProps>;
  /** What its `@` menu lists, under its headings: users and issues, people and pages. People alone when unset. */
  mentions?: MentionSection[];
  /** What its message box says while empty. "How can I help you today?" when unset. */
  placeholder?: string;
  /** The scene also has a conversation view, beside its new-chat page. */
  chat?: boolean;
  /** The product's own page colors, light and dark, for a surface shown alone. */
  surface: { background: string; color: string };
  /** Its colors for text and backgrounds, from its folder's palette.ts. */
  palette: Palette;
}

/** What a style's message box takes. */
export interface StyleComposerProps {
  placeholder?: string;
  /** Gets the message: its text, and its document for showing it with its marks and mentions. */
  onSend: (message: Message) => void;
  /** Menus: `<MentionMenu people={…} />` or `<MentionMenu sections={…} />`. */
  children?: ReactNode;
  /** A reply is streaming in: the box shows Stop in Send's place, which calls `onStop`. */
  streaming?: boolean;
  onStop?: () => void;
  /** Open your last message to edit, for a box whose ↑ does (Slack's). */
  onEditLast?: () => void;
}

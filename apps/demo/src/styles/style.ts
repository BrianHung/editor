import type { Node } from "prosemirror-model";
import type { ComponentType, ReactNode } from "react";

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
  /** The scene also has a conversation view, beside its new-chat page. */
  chat?: boolean;
  /** The product's own page colors, light and dark, for a surface shown alone. */
  surface: { background: string; color: string };
}

/** What a style's message box takes. */
export interface StyleComposerProps {
  placeholder?: string;
  /** Gets the text, and the document for showing it with its marks and mentions. */
  onSend: (text: string, doc?: Node) => void;
  /** Menus: `<MentionMenu people={…} />`. */
  children?: ReactNode;
}

import type { ComponentType } from "react";
import { version } from "../../../../packages/react/package.json";
import tokens from "../looks.css?raw";
import { type LookComposerProps, ld } from "./kit";
import { ChatGPTComposer, ChatGPTScene } from "./chatgpt";
import { ClaudeComposer, ClaudeScene } from "./claude";
import { LinearScene } from "./linear";
import { NotionScene } from "./notion";
import { SlackComposer, SlackScene } from "./slack";

export type LookId = "notion" | "linear" | "slack" | "claude" | "chatgpt";

/** A chat app's two pages: a new chat with its greeting, and a conversation in progress. */
export type SceneView = "home" | "chat";

export interface Look {
  id: LookId;
  label: string;
  /** The registry item the scene is built on. */
  item: "page-editor" | "message-composer";
  Scene: ComponentType<{ view?: SceneView }>;
  /** The product's message box, composed from the registry's parts; the plain `MessageComposer` when unset. */
  Composer?: ComponentType<LookComposerProps>;
  /** The scene also has a conversation view, beside its new-chat page. */
  chat?: boolean;
  /** The product's own page colors, light and dark, for a surface shown alone. */
  surface: { background: string; color: string };
}

export const LOOKS: Look[] = [
  { id: "notion", label: "Notion", item: "page-editor", Scene: NotionScene, surface: { background: ld("#fff", "#191919"), color: ld("#2c2c2b", "#f0efed") } },
  {
    id: "linear",
    label: "Linear",
    item: "page-editor",
    Scene: LinearScene,
    surface: { background: ld("lch(97.94 0.5 282)", "lch(5.52 0.4 272)"), color: ld("lch(19.588 1.25 282)", "lch(90.451 1.2 272)") },
  },
  {
    id: "slack",
    label: "Slack",
    item: "message-composer",
    Scene: SlackScene,
    Composer: SlackComposer,
    surface: { background: ld("#fff", "#1a1d21"), color: ld("#1d1c1d", "#d1d2d3") },
  },
  {
    id: "claude",
    label: "Claude",
    item: "message-composer",
    Scene: ClaudeScene,
    Composer: ClaudeComposer,
    chat: true,
    surface: { background: ld("#faf9f5", "#262624"), color: ld("#141413", "#faf9f5") },
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    item: "message-composer",
    Scene: ChatGPTScene,
    Composer: ChatGPTComposer,
    chat: true,
    surface: { background: ld("#fff", "#212121"), color: ld("#0d0d0d", "#fff") },
  },
];

export const lookById = (id: string) => LOOKS.find((l) => l.id === id) ?? LOOKS[0]!;

const registry = import.meta.glob<string>("../../registry/*.tsx", { eager: true, query: "?raw", import: "default" });
const scenes = import.meta.glob<string>("./*.tsx", { eager: true, query: "?raw", import: "default" });

/** A registry item's source, as `npx shadcn add` writes it to components/ui. */
export const registrySource = (item: string) => registry[`../../registry/${item}.tsx`] ?? "";

/** A look's scene: the registry components in place. */
export const sceneSource = (id: LookId) => scenes[`./${id}.tsx`] ?? "";

/** A look's tokens: its rule in looks.css. */
export function tokensSource(id: LookId) {
  const start = tokens.indexOf(`.look-${id} {`);
  if (start < 0) return "";
  return tokens.slice(start, tokens.indexOf("\n}", start) + 2);
}

/** The registry, served from the npm package by jsDelivr, so installing needs no site of ours. */
export const REGISTRY = `https://cdn.jsdelivr.net/npm/@editor-components/react@${version}/r`;

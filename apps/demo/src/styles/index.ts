import { version } from "../../../../packages/react/package.json";
import { ld } from "./kit";
import type { Style, StyleId } from "./style";
import { ChatGPTComposer } from "./chatgpt/composer";
import { ChatGPTScene } from "./chatgpt/scene";
import { ClaudeComposer } from "./claude/composer";
import { ClaudeScene } from "./claude/scene";
import { LINEAR_MENTIONS } from "./linear/menus";
import { LinearScene } from "./linear/scene";
import { NOTION_MENTIONS } from "./notion/menus";
import { NotionScene } from "./notion/scene";
import { PALETTES } from "./palettes";
import { people } from "./people";
import { SlackComposer } from "./slack/composer";
import { SlackScene } from "./slack/scene";

export type { SceneView, Style, StyleComposerProps, StyleId } from "./style";

/** The styles, the first the default. */
export const STYLES: [Style, ...Style[]] = [
  {
    id: "notion",
    palette: PALETTES.notion,
    label: "Notion",
    item: "page-editor",
    Scene: NotionScene,
    mentions: NOTION_MENTIONS(people),
    surface: { background: ld("#fff", "#191919"), color: ld("#2c2c2b", "#f0efed") },
  },
  {
    id: "linear",
    palette: PALETTES.linear,
    label: "Linear",
    item: "page-editor",
    Scene: LinearScene,
    mentions: LINEAR_MENTIONS,
    placeholder: "Leave a comment...",
    surface: { background: ld("lch(97.94 0.5 282)", "lch(5.52 0.4 272)"), color: ld("lch(19.588 1.25 282)", "lch(90.451 1.2 272)") },
  },
  {
    id: "slack",
    palette: PALETTES.slack,
    label: "Slack",
    item: "message-composer",
    Scene: SlackScene,
    Composer: SlackComposer,
    placeholder: "Message #general",
    surface: { background: ld("#fff", "#1a1d21"), color: ld("#1d1c1d", "#d1d2d3") },
  },
  {
    id: "claude",
    palette: PALETTES.claude,
    label: "Claude",
    item: "message-composer",
    Scene: ClaudeScene,
    Composer: ClaudeComposer,
    chat: true,
    surface: { background: ld("#fff", "#191919"), color: ld("rgb(0 0 0 / 0.9)", "rgb(255 255 255 / 0.93)") },
  },
  {
    id: "chatgpt",
    palette: PALETTES.chatgpt,
    label: "ChatGPT",
    item: "message-composer",
    Scene: ChatGPTScene,
    Composer: ChatGPTComposer,
    placeholder: "Ask ChatGPT",
    chat: true,
    surface: { background: ld("#fff", "#212121"), color: ld("#0d0d0d", "#fff") },
  },
];

export const styleById = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES[0];

const registry = import.meta.glob<string>("../../registry/*.tsx", { eager: true, query: "?raw", import: "default" });
const sources = import.meta.glob<string>("./*/*.tsx", { eager: true, query: "?raw", import: "default" });
// A style's stylesheet ships in @editor-components/react, as `@editor-components/react/styles/<id>.css`.
const stylesheets = import.meta.glob<string>("../../../../packages/react/src/styles/*.css", { eager: true, query: "?raw", import: "default" });

/** A registry item's source, as `npx shadcn add` writes it to components/ui. */
export const registrySource = (item: string) => registry[`../../registry/${item}.tsx`] ?? "";

/** A style's file: its scene, composer or stylesheet. */
export const styleSource = (id: StyleId, file: "scene.tsx" | "composer.tsx" | "style.css") =>
  (file === "style.css" ? stylesheets[`../../../../packages/react/src/styles/${id}.css`] : sources[`./${id}/${file}`]) ?? "";

/** The registry, served from the npm package by jsDelivr, so installing needs no site of ours. */
export const REGISTRY = `https://cdn.jsdelivr.net/npm/@editor-components/react@${version}/r`;

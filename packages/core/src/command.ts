import { baseKeymap } from "prosemirror-commands";
import type { Command } from "prosemirror-state";
import { defineKeymap } from "./builtins";
import { type Extension, Priority, union, withPriority } from "./extension";
import { defineFacet, type Facet, facetValue } from "./facet";

/**
 * A ProseMirror `Command` that extensions extend, as Wordgard's commands are: run, it asks each
 * handler in priority order until one applies, then its fallback. Keys bind to the command, so a
 * key, a toolbar button and a mobile return key all run the same handlers.
 */
export interface NamedCommand extends Command {
  /** Its name, for debugging. */
  readonly name: string;
  /** The handlers, highest priority first. */
  readonly handlers: Facet<Command>;
  /** An extension that adds a handler. Several in one priority run in the order given. */
  handler(handler: Command): Extension;
  /** Its keys bound to it, at low priority. Any handler adds it; add it alone to bind the keys with only the fallback. */
  readonly keymap: Extension;
}

/** Options for `defineCommand`. */
export interface CommandOptions {
  /** Keys bound to the command, at low priority, once any extension adds a handler: `["Enter"]`. */
  keys?: readonly string[];
  /** What runs when no handler applies. */
  fallback?: Command;
}

/** A command that extensions add handlers to: `const toggleFold = defineCommand("toggleFold", { keys: ["Mod-."] })`. */
export function defineCommand(name: string, { keys = [], fallback }: CommandOptions = {}): NamedCommand {
  const command: Command = (state, dispatch, view) => {
    for (const handler of facetValue(state, handlers)) if (handler(state, dispatch, view)) return true;
    return fallback ? fallback(state, dispatch, view) : false;
  };
  // The keys run the command itself, which reads the handlers from the state at the key press.
  const bound = keys.length ? withPriority(defineKeymap(Object.fromEntries(keys.map((key) => [key, command]))), Priority.low) : union();
  const handlers = defineFacet<Command>({ name: `${name} handlers`, enables: keys.length ? bound : undefined });
  Object.defineProperty(command, "name", { value: name });
  return Object.assign(command, { handlers, handler: (handler: Command) => handlers.of(handler), keymap: bound }) as NamedCommand;
}

/** An extension that adds a handler to a command: `handle(enter, leaveQuote)`, the same as `enter.handler(leaveQuote)`. */
export const handle = (command: NamedCommand, handler: Command): Extension => command.handler(handler);

/** Enter: handlers, then ProseMirror's own (a new line in code, split the block, lift an empty one). */
export const enter = defineCommand("enter", { keys: ["Enter"], fallback: baseKeymap.Enter });
/** Backspace: handlers, then ProseMirror's own (delete the selection, join backward, select the node before). */
export const deleteBackward = defineCommand("deleteBackward", { keys: ["Backspace"], fallback: baseKeymap.Backspace });
/** Delete: handlers, then ProseMirror's own (delete the selection, join forward, select the node after). */
export const deleteForward = defineCommand("deleteForward", { keys: ["Delete"], fallback: baseKeymap.Delete });
/** Tab: handlers only. */
export const indent = defineCommand("indent", { keys: ["Tab"] });
/** Shift+Tab: handlers only. */
export const outdent = defineCommand("outdent", { keys: ["Shift-Tab"] });

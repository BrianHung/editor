import type { DecorationAttrs } from "prosemirror-view";

/** Who a collaborator is, as their caret shows it. */
export interface CollaboratorIdentity {
  /** Stable for as long as they are here: a client, peer or connection id. */
  id: string;
  /** The name on their caret. */
  name: string;
  /** Their caret's and selection's color: any CSS color. */
  color: string;
}

/**
 * Another person's caret: a line in their color with their name above it. The whole caret is
 * `aria-hidden`, so a screen reader neither reads the name as part of the text nor announces moves.
 *
 * ```html
 * <span data-slot="collaborator-caret" data-collaborator="ada" style="--editor-collab-color: #2383e2" aria-hidden="true">
 *   <span data-slot="collaborator-label">Ada</span>
 * </span>
 * ```
 *
 * The label has `data-idle` while they haven't moved for a while; the styles hide it then, and show
 * it again on hover.
 */
export function createCaret({ id, name, color }: CollaboratorIdentity, { idle = false }: { idle?: boolean } = {}): HTMLElement {
  const caret = document.createElement("span");
  caret.setAttribute("data-slot", "collaborator-caret");
  caret.setAttribute("data-collaborator", id);
  caret.setAttribute("aria-hidden", "true");
  caret.style.setProperty("--editor-collab-color", color);
  if (idle) caret.setAttribute("data-idle", "");
  const label = document.createElement("span");
  label.setAttribute("data-slot", "collaborator-label");
  label.textContent = name;
  // Word joiners keep the caret on the line of the text beside it.
  caret.append("⁠", label, "⁠");
  return caret;
}

/** The attributes of another person's selection: `data-collaborator-selection`, in their color. */
export function selectionAttrs({ id, color }: CollaboratorIdentity): DecorationAttrs {
  return { "data-collaborator-selection": "", "data-collaborator": id, style: `--editor-collab-color: ${color}` };
}

/** How long a collaborator who hasn't moved keeps their name shown, by default. */
export const DEFAULT_IDLE_AFTER = 3000;

/**
 * When each collaborator last moved, and the `data-idle` attribute on their carets that follows it.
 * A caret drawn while they are active shows its name; `idleAfter` ms after their last move, every
 * caret of theirs in the editor gets `data-idle`.
 */
export class Activity {
  readonly #since = new Map<string, number>();
  readonly #timers = new Map<string, ReturnType<typeof setTimeout>>();
  #root: HTMLElement | null = null;

  constructor(readonly idleAfter: number = DEFAULT_IDLE_AFTER) {}

  /** The editor's element, where carets are found. */
  attach(root: HTMLElement) {
    this.#root = root;
  }

  /** Stops every timer. */
  destroy() {
    for (const timer of this.#timers.values()) clearTimeout(timer);
    this.#timers.clear();
    this.#root = null;
  }

  /** They moved: show their name, and hide it `idleAfter` ms from now. */
  touch(id: string) {
    this.#since.set(id, Date.now());
    this.#mark(id, false);
    clearTimeout(this.#timers.get(id));
    this.#timers.set(
      id,
      setTimeout(() => {
        this.#timers.delete(id);
        this.#mark(id, true);
      }, this.idleAfter),
    );
  }

  /** Whether their name is hidden. Someone not seen before has just arrived, so they count as moving. */
  isIdle(id: string): boolean {
    const since = this.#since.get(id);
    if (since === undefined) {
      this.touch(id);
      return false;
    }
    return Date.now() - since >= this.idleAfter;
  }

  /** Someone left. */
  forget(id: string) {
    this.#since.delete(id);
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
  }

  #mark(id: string, idle: boolean) {
    if (!this.#root) return;
    for (const caret of this.#root.querySelectorAll("[data-slot=collaborator-caret]")) {
      if (caret.getAttribute("data-collaborator") === id) caret.toggleAttribute("data-idle", idle);
    }
  }
}

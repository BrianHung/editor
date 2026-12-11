import { type Command, EditorState } from "prosemirror-state";

/**
 * The commands in a module's exports: each function of two or three parameters (`state, dispatch,
 * view`) that answers a state with a boolean, and each creator of no parameters that gives one. A
 * creator that needs its arguments is left out: pass it, with them, to `dryRunsThatApply` yourself.
 */
export function commandsIn(exports: Readonly<Record<string, unknown>>, state: EditorState): [string, Command][] {
  const out: [string, Command][] = [];
  const answers = (f: AnyFunction) => f.length >= 2 && f.length <= 3 && typeof quietly(() => f(state)) === "boolean";
  for (const [name, value] of Object.entries(exports)) {
    if (!isFunction(value) || /^(define|use|render|download|load)[A-Z]/.test(name) || isClass(value)) continue;
    const made = value.length === 0 ? quietly(() => value()) : undefined;
    const command = isFunction(made) && answers(made) ? made : answers(value) ? value : null;
    if (command) out.push([command === value ? name : `${name}()`, (state, dispatch, view) => command(state, dispatch, view) === true]);
  }
  return out;
}

/** What `f` returns, or undefined when it throws; a promise's failure is let go. */
function quietly(f: () => unknown): unknown {
  try {
    const out = f();
    if (out instanceof Promise) out.catch(() => {});
    return out;
  } catch {
    return undefined;
  }
}

type AnyFunction = (...args: unknown[]) => unknown;
const isFunction = (value: unknown): value is AnyFunction => typeof value === "function";
const isClass = (f: AnyFunction) => /^class\b/.test(Function.prototype.toString.call(f));

/**
 * Each command asked without `dispatch` (can it run?) in each state, as a menu asks it: those that
 * made a state while answering, by `EditorState.apply`, `applyTransaction`, `create` or
 * `reconfigure`, as `"name in state"`. prosemirror-commands' commands only answer then: what they
 * would do is worked out only when there is a `dispatch` to give it to.
 */
export function dryRunsThatApply(states: readonly (readonly [string, EditorState])[], commands: readonly (readonly [string, Command])[]): string[] {
  let made = 0;
  const proto = EditorState.prototype;
  const saved = { apply: proto.apply, applyTransaction: proto.applyTransaction, reconfigure: proto.reconfigure, create: EditorState.create };
  proto.apply = function (this: EditorState, ...args) {
    made++;
    return saved.apply.apply(this, args);
  };
  proto.applyTransaction = function (this: EditorState, ...args) {
    made++;
    return saved.applyTransaction.apply(this, args);
  };
  proto.reconfigure = function (this: EditorState, ...args) {
    made++;
    return saved.reconfigure.apply(this, args);
  };
  EditorState.create = (...args) => {
    made++;
    return saved.create(...args);
  };
  const failed: string[] = [];
  try {
    for (const [name, command] of commands) {
      const at = states.find(([, state]) => {
        made = 0;
        try {
          command(state);
        } catch {
          // A command that throws on a state it wasn't made for isn't what this looks for.
        }
        return made > 0;
      });
      if (at) failed.push(`${name} in ${at[0]}`);
    }
  } finally {
    Object.assign(proto, { apply: saved.apply, applyTransaction: saved.applyTransaction, reconfigure: saved.reconfigure });
    EditorState.create = saved.create;
  }
  return failed;
}

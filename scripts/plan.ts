// What a check means to do, so one that does less fails instead of passing on what it skipped.
//
// A check that runs units of work (apps to install, workspaces to test, programs to type-check)
// names them first. Each unit is marked done as it ends, and the check ends with `finish()`, which
// fails, naming each unit that never ran. A unit lost to a bug in the check (a task that was never
// awaited, a loop that ended early) is as much a failure as one that failed.

/**
 * The plan of the check named `what`: `units`, each a distinct name. `done(unit)` marks one done;
 * `finish()` throws unless every one is, and says how many ran.
 */
export function plan(what: string, units: readonly string[]) {
  const pending = new Set(units);
  if (pending.size !== units.length) throw new Error(`${what}: the plan names a unit twice`);
  if (!units.length) throw new Error(`${what}: the plan has nothing to run`);
  return {
    done(unit: string) {
      if (!pending.delete(unit)) throw new Error(`${what}: "${unit}" ran, but isn't in the plan or ran twice`);
    },
    finish() {
      if (pending.size) throw new Error(`${what}: ${pending.size} of ${units.length} planned never ran: ${[...pending].join(", ")}`);
      console.log(`${what}: ${units.length} of ${units.length} planned ran`);
    },
  };
}

/** Waits for every task, then fails with the first that failed. Each must be a promise: a value that isn't is a task that never ran. */
export async function settled(tasks: readonly unknown[]): Promise<void> {
  const odd = tasks.findIndex((task) => !(task instanceof Promise));
  if (odd >= 0) throw new TypeError(`settled: task ${odd} is ${typeof tasks[odd]}, not a promise`);
  const failed = (await Promise.allSettled(tasks)).find((result) => result.status === "rejected");
  if (failed?.status === "rejected") throw failed.reason;
}

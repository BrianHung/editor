import type { DiagnosticCodes } from "./diagnostic-codes";

/**
 * What a diagnostic is called, `<package>/<what>` in kebab-case: `"core/not-in-schema"`,
 * `"comments/range-outside-doc"`. One of `DiagnosticCodes`, which another package adds to; each is
 * listed in docs/api-conventions.md's table.
 */
export type DiagnosticCode = keyof DiagnosticCodes;

/** A diagnostic: a code that a test or a log can switch on, and words for a person. */
export interface EditorDiagnostic {
  readonly code: DiagnosticCode;
  readonly message: string;
}

/**
 * An error the packages throw: a standard `Error`, `RangeError` or `TypeError` with a `code`, as
 * Node's own errors carry one, so `instanceof RangeError` still tells a bad position.
 */
export type EditorError = Error & EditorDiagnostic;

/** @internal Options for {@link editorError}. */
export interface EditorErrorOptions {
  /** The error's class: `RangeError` for a position or value out of range, `TypeError` for a value of the wrong kind. `Error` by default. */
  kind?: ErrorConstructor | RangeErrorConstructor | TypeErrorConstructor;
  /** The error that led to this one. */
  cause?: unknown;
}

/** @internal An error with a code, to throw: `throw editorError("core/no-dom", "htmlOf needs a DOM.")`. */
export function editorError(code: DiagnosticCode, message: string, { kind = Error, cause }: EditorErrorOptions = {}): EditorError {
  return Object.assign(new kind(message, cause === undefined ? undefined : { cause }), { code });
}

/** Whether `error` is a diagnostic error, with `code` when it is given. */
export function isEditorError(error: unknown, code?: DiagnosticCode): error is EditorError {
  if (!(error instanceof Error) || !("code" in error) || typeof error.code !== "string") return false;
  return code === undefined ? error.code.includes("/") : error.code === code;
}

/** @internal Warns of a mistake that doesn't stop the editor, with its code after the words, as a log can find it. */
export function logWarning(code: DiagnosticCode, message: string) {
  console.warn(`${message} [${code}]`);
}

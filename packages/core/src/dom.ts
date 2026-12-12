/*
 * DOM nodes told apart by `nodeType`, as prosemirror-view does: `instanceof Element` is false for an
 * element of another window, such as an editor's in an iframe.
 */

/** Whether `value` is a DOM node, of any window. */
export const isDOMNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "nodeType" in value && typeof value.nodeType === "number";

/** Whether `value` is an element, of any window. */
export const isDOMElement = (value: unknown): value is Element => isDOMNode(value) && value.nodeType === 1;

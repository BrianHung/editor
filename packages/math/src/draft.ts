/**
 * The attribute the open equation's node decoration carries its draft in. A node view gets it as a
 * prop (react-prosemirror merges a node decoration's attributes into the view's props), so it
 * previews the draft without reading state.
 */
export const MATH_DRAFT_ATTR = "data-math-draft";

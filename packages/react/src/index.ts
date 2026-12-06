export * as Editor from "./index.parts";
export { shallowEqual, useCommand, useCompartment, useEditable, useEditorState, useEditorView, useExtension } from "./hooks";
export { EditorContent, type EditorContentProps } from "./content";
export { EditorRoot, type EditorRootProps } from "./root";
export { defineMarkComponent, defineNodeComponent, type MarkViewComponentProps, type NodeViewComponentProps } from "./components";
export { chipAnchor, elementAnchor, lineAnchor, rangeAnchor, rectOf, type VirtualAnchor } from "./anchor";
export { PortalContainer, usePortalContainer } from "./portal";

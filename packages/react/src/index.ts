export * as Editor from "./index.parts";
export { shallowEqual, useCommand, useCompartment, useEditable, useEditorState, useMode, useEditorView, useExtension } from "./hooks";
export {
  defineMarkComponents,
  defineNodeComponents,
  type MarkViewComponentProps,
  type NodeProps,
  type NodeViewComponentProps,
  useNodeProps,
} from "./components";
export { elementAnchor, lineAnchor, rangeAnchor, rectOf, scrollerOf, type VirtualAnchor } from "./anchor";
export { PortalContainerProvider, type PortalContainerProviderProps, usePortalContainer } from "./portal";
export { defaultModeLabels, ModeLabels } from "./content";

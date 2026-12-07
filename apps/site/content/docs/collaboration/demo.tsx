import dynamic from "next/dynamic";

const loading = () => <div className="h-40 w-full" />;

/** Each example in the browser only, and only once its page is open: the CRDT libraries are WebAssembly or large. */
const demos = {
  yjs: dynamic(() => import("@/pages/examples/collaboration/yjs").then((m) => m.YjsDemo), { ssr: false, loading }),
  automerge: dynamic(() => import("@/pages/examples/collaboration/automerge").then((m) => m.AutomergeDemo), { ssr: false, loading }),
  loro: dynamic(() => import("@/pages/examples/collaboration/loro").then((m) => m.LoroDemo), { ssr: false, loading }),
};

export function CollaborationDemo({ binding }: { binding: keyof typeof demos }) {
  const Demo = demos[binding];
  return <Demo />;
}

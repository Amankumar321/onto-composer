// Two views via the URL hash (refresh and back work; no router library, no server rewrites):
//   #/                 → workflow canvas
//   #/presets/:id      → layout editor
import { useEffect, useSyncExternalStore } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useApp } from "../state/app";
import { EditorPage } from "../ui/editor/EditorPage";
import { WorkflowPage } from "../ui/workflow/WorkflowPage";
import { Toast } from "../ui/Toast";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);

export function App() {
  const hash = useHash();
  const { status, error, init } = useApp();
  useEffect(() => void init(), [init]);

  if (status === "loading") return <Centered>Loading demo assets…</Centered>;
  if (status === "error") return <Centered>Couldn't start: {error}</Centered>;

  const m = hash.match(/^#\/presets\/([^/]+)$/);
  const view = m ? <EditorPage presetId={decodeURIComponent(m[1]!)} /> : <WorkflowPage />;
  return (
    <TooltipProvider>
      {view}
      <Toast />
    </TooltipProvider>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid h-screen place-items-center p-8 text-sm">{children}</div>;
}

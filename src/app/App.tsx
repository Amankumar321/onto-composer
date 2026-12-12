// Two views via the URL hash (refresh and back work; no router library, no server rewrites):
//   #/                 → workflow canvas (step 3)
//   #/presets/:id      → layout editor
import { useEffect, useSyncExternalStore } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useApp } from "../state/app";
import { EditorPage } from "../ui/editor/EditorPage";
import { Toast } from "../ui/Toast";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);

export function App() {
  const hash = useHash();
  const { status, error, presets, init } = useApp();
  useEffect(() => void init(), [init]);

  if (status === "loading") return <Centered>Loading demo assets…</Centered>;
  if (status === "error") return <Centered>Couldn't start: {error}</Centered>;

  const m = hash.match(/^#\/presets\/([^/]+)$/);
  const view = m ? <EditorPage presetId={decodeURIComponent(m[1]!)} /> : <Home presets={Object.values(presets)} />;
  return (
    <TooltipProvider>
      {view}
      <Toast />
    </TooltipProvider>
  );
}

function Home({ presets }: { presets: { id: string; name: string }[] }) {
  return (
    <Centered>
      <div className="space-y-3 text-left">
        <h1 className="text-lg font-semibold">Onto Composer</h1>
        <p className="text-sm text-muted-foreground">The workflow canvas comes next. Presets:</p>
        <ul className="list-disc pl-5 text-sm">
          {presets.map((p) => (
            <li key={p.id}>
              <a className="underline" href={`#/presets/${encodeURIComponent(p.id)}`}>
                {p.name}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid h-screen place-items-center p-8 text-sm">{children}</div>;
}

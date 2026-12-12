import { AlertTriangle, XCircle } from "lucide-react";
import type { Issue } from "../../core/render/issues";
import { cn } from "@/lib/utils";

export function IssueList({ issues, onPick }: { issues: Issue[]; onPick?: (i: Issue) => void }) {
  return (
    <ul className="space-y-1">
      {issues.map((i, n) => (
        <li key={n}>
          <button
            type="button"
            disabled={!onPick}
            onClick={() => onPick?.(i)}
            className={cn(
              "flex w-full items-start gap-2 rounded px-2 py-1.5 text-left text-xs",
              i.severity === "error" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900",
              onPick && "hover:brightness-95",
            )}
          >
            {i.severity === "error" ? <XCircle className="mt-px size-3.5 shrink-0" /> : <AlertTriangle className="mt-px size-3.5 shrink-0" />}
            <span>
              {i.message}
              <span className="ml-1 font-mono text-[10px] opacity-60">{i.code}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

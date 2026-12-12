// Small control kit for the inspector. Every control reports live changes (→ draft) and a final commit.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HexColorPicker } from "react-colorful";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="grid grid-cols-[88px_1fr] items-center gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0">
        {children}
        {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
      </div>
    </label>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="space-y-2 border-b px-3 py-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

/**
 * Number input: typing previews live (onLive), Enter/blur commits once (onCommit), Esc cancels.
 * Arrow keys step by `step` (Shift ×10).
 */
export function NumberField({
  value,
  onLive,
  onCommit,
  onCancel,
  step = 1,
  min,
  max,
  suffix,
  className,
  ariaLabel,
}: {
  value: number;
  onLive?: (v: number) => void;
  onCommit: (v: number) => void;
  onCancel?: () => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(fmt(value));
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setText(fmt(value));
  }, [value]);

  const parse = (s: string) => {
    const n = Number(s);
    if (s.trim() === "" || !Number.isFinite(n)) return null;
    return clamp(n, min, max);
  };
  const commit = () => {
    editing.current = false;
    const n = parse(text);
    if (n === null) {
      setText(fmt(value));
      onCancel?.();
    } else {
      setText(fmt(n)); // shows the clamped value even if it equals the current one
      onCommit(n);
    }
  };

  return (
    <div className={cn("relative", className)}>
      <Input
        aria-label={ariaLabel}
        className="h-7 px-2 pr-7 text-xs tabular-nums"
        value={text}
        inputMode="decimal"
        onFocus={() => (editing.current = true)}
        onChange={(e) => {
          setText(e.target.value);
          const n = parse(e.target.value);
          if (n !== null) onLive?.(n);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          else if (e.key === "Escape") {
            editing.current = false;
            setText(fmt(value));
            onCancel?.();
            (e.target as HTMLInputElement).blur();
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const base = parse(text) ?? value;
            const n = clamp(round(base + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1)), min, max);
            setText(fmt(n));
            onLive?.(n);
          }
        }}
      />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-muted-foreground">{suffix}</span>}
    </div>
  );
}

const round = (n: number) => Math.round(n * 1000) / 1000;
const fmt = (n: number) => String(round(n));
const clamp = (n: number, min?: number, max?: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));

export function NativeSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  /** `group` puts options under a heading (an <optgroup>); options of one group must be next to each other. */
  options: readonly { value: T; label: string; group?: string }[];
  onChange: (v: T) => void;
  ariaLabel?: string;
}) {
  const option = (o: { value: T; label: string }) => (
    <option key={o.value} value={o.value}>
      {o.label}
    </option>
  );
  const parts: (typeof options[number] | { group: string; items: typeof options[number][] })[] = [];
  for (const o of options) {
    const last = parts.at(-1);
    if (!o.group) parts.push(o);
    else if (last && "items" in last && last.group === o.group) last.items.push(o);
    else parts.push({ group: o.group, items: [o] });
  }
  return (
    <select
      aria-label={ariaLabel}
      className="h-7 w-full rounded-md border bg-background px-2 text-xs"
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {parts.map((p) =>
        "items" in p ? (
          <optgroup key={p.group} label={p.group}>
            {p.items.map(option)}
          </optgroup>
        ) : (
          option(p)
        ),
      )}
    </select>
  );
}

/** Segmented buttons (alignment, fit…). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly { value: T; label: ReactNode; title: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-md border p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-label={o.title}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn("h-6 min-w-7 rounded px-1.5 text-xs", o.value === value ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Hex color: swatch opens a picker (live), hex text field (commit on Enter/blur). */
export function ColorField({ value, onLive, onCommit }: { value: string; onLive: (hex: string) => void; onCommit: (hex: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);
  const latest = useRef(value);
  useEffect(() => setText(value), [value]);
  const ref = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !popRef.current?.contains(e.target as Node)) {
        setOpen(false);
        onCommit(latest.current);
      }
    };
    // The popover is fixed to the window, so it closes (and keeps the colour) if the panel scrolls or the window resizes.
    const done = () => {
      setOpen(false);
      onCommit(latest.current);
    };
    document.addEventListener("pointerdown", close, true); // capture: canvas boxes stop propagation
    document.addEventListener("scroll", done, true);
    window.addEventListener("resize", done);
    return () => {
      document.removeEventListener("pointerdown", close, true);
      document.removeEventListener("scroll", done, true);
      window.removeEventListener("resize", done);
    };
  }, [open, onCommit]);
  const valid = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);
  return (
    <div ref={ref} className="relative flex items-center gap-2">
      <button
        type="button"
        aria-label="Pick color"
        className="size-7 shrink-0 rounded-md border"
        style={{ background: value }}
        onClick={(e) => {
          latest.current = value;
          // Keep the popover inside the window: under the swatch, or above it near the bottom edge.
          const r = e.currentTarget.getBoundingClientRect();
          const W = 216, H = 216, M = 8;
          const left = Math.min(Math.max(M, r.left), window.innerWidth - W - M);
          const top = r.bottom + 6 + H + M <= window.innerHeight ? r.bottom + 6 : Math.max(M, r.top - 6 - H);
          setPos({ left, top });
          setOpen((o) => !o);
        }}
      />
      <Input
        className="h-7 px-2 text-xs uppercase tabular-nums"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (valid(e.target.value)) onLive(e.target.value.toUpperCase());
        }}
        onBlur={() => (valid(text) ? onCommit(text.toUpperCase()) : setText(value))}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
      {open &&
        pos &&
        // A portal, not a child: the field sits in a <label>, and a click inside a label "clicks" its button,
        // which toggled the picker shut on the first drag.
        createPortal(
        <div ref={popRef} className="fixed z-50 rounded-lg border bg-popover p-2 shadow-lg" style={pos}>
          <HexColorPicker
            color={value}
            onChange={(c) => {
              latest.current = c.toUpperCase();
              onLive(latest.current);
            }}
          />
        </div>,
        document.body,
      )}
    </div>
  );
}

/** Required / optional pill for a preset input. Same control on the Composer ports and in the editor's Inputs list. */
export function RequiredToggle({ required, onChange, className }: { required: boolean; onChange(required: boolean): void; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={required}
      title={required ? "Required: an output without a value is an error and can't be exported. Click to make optional." : "Optional: with no value, its layers are hidden. Click to make required."}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!required);
      }}
      className={cn(
        "nodrag shrink-0 rounded-full border px-1.5 text-[10px] leading-4",
        required ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:border-foreground/40",
        className,
      )}
    >
      {required ? "required" : "optional"}
    </button>
  );
}

/** Text that looks like a label until you click it. Commits on Enter or blur; Esc or an empty value reverts. */
export function InlineText({ value, onCommit, ariaLabel, className }: { value: string; onCommit(v: string): void; ariaLabel: string; className?: string }) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(value);
  }
  return (
    <input
      aria-label={ariaLabel}
      title="Click to rename"
      className={cn(
        "nodrag min-w-0 rounded border border-transparent bg-transparent px-1 hover:border-border focus:border-ring focus:bg-background focus:outline-none",
        className,
      )}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const t = text.trim();
        if (!t) setText(value);
        else if (t !== value) onCommit(t);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setText(value);
          setTimeout(() => (e.target as HTMLInputElement).blur());
        }
        e.stopPropagation(); // typing here must not trigger editor/canvas shortcuts (Delete, arrows)
      }}
    />
  );
}

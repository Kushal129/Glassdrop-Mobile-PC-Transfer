import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

export type ToastType = "default" | "info" | "success" | "error" | "warning";

export type ToastOptions = {
  id?: string;
  description?: ReactNode;
  duration?: number;
  type?: ToastType;
};

type ToastItem = {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  type: ToastType;
};

type Listener = (items: ToastItem[]) => void;

const DEFAULT_DURATION_MS = 2400;
const MAX_STORED_TOASTS = 5;

let nextId = 1;
let toasts: ToastItem[] = [];
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<Listener>();

function emit() {
  const snapshot = toasts.slice();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function clearTimer(id: string) {
  const timer = timers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

function dismissToast(id?: string) {
  if (id === undefined) {
    for (const timer of timers.values()) {
      clearTimeout(timer);
    }
    timers.clear();
    if (toasts.length === 0) return;
    toasts = [];
    emit();
    return;
  }

  clearTimer(id);
  const next = toasts.filter((item) => item.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  emit();
}

function pushToast(title: ReactNode, type: ToastType = "default", opts?: ToastOptions): string {
  const id = opts?.id ?? `glass-toast-${nextId++}`;
  const duration = opts?.duration ?? DEFAULT_DURATION_MS;
  const resolvedType = opts?.type ?? type;

  clearTimer(id);

  const item: ToastItem = {
    id,
    title,
    description: opts?.description,
    type: resolvedType,
  };

  // Place newest first, deduplicating matching id and capping history
  toasts = [item, ...toasts.filter((t) => t.id !== id)].slice(0, MAX_STORED_TOASTS);

  // Clear timers for any evicted items
  const liveIds = new Set(toasts.map((t) => t.id));
  for (const key of Array.from(timers.keys())) {
    if (!liveIds.has(key)) clearTimer(key);
  }

  if (duration > 0) {
    const timer = setTimeout(() => dismissToast(id), duration);
    timers.set(id, timer);
  }

  emit();
  return id;
}

export type ToastFn = {
  (message: ReactNode, opts?: ToastOptions): string;
  success: (message: ReactNode, opts?: ToastOptions) => string;
  error: (message: ReactNode, opts?: ToastOptions) => string;
  info: (message: ReactNode, opts?: ToastOptions) => string;
  warning: (message: ReactNode, opts?: ToastOptions) => string;
  dismiss: (id?: string) => void;
};

export const toast: ToastFn = Object.assign(
  (message: ReactNode, opts?: ToastOptions) => pushToast(message, "default", opts),
  {
    success: (message: ReactNode, opts?: ToastOptions) => pushToast(message, "success", opts),
    error: (message: ReactNode, opts?: ToastOptions) => pushToast(message, "error", opts),
    info: (message: ReactNode, opts?: ToastOptions) => pushToast(message, "info", opts),
    warning: (message: ReactNode, opts?: ToastOptions) => pushToast(message, "warning", opts),
    dismiss: dismissToast,
  },
);

export function createToaster() {
  return {
    add: (opts: { title?: ReactNode; description?: ReactNode; type?: ToastType; duration?: number; id?: string }) =>
      pushToast(opts.title ?? "", opts.type ?? "default", opts),
    dismiss: dismissToast,
    clear: () => dismissToast(),
  };
}

export type GlassToasterProps = {
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  maxVisible?: number;
  expanded?: boolean;
  gather?: boolean;
  offset?: number;
  title?: ReactNode;
  labels?: { less?: string; clear?: string };
  tint?: number;
  blur?: number;
  optics?: Record<string, unknown>;
  className?: string;
  toaster?: unknown;
  "aria-label"?: string;
};

/**
 * Self-contained OLED pill toaster centered cleanly inside mobile safe areas.
 * No third-party region positioning, no WebGL, no dismiss button clipping.
 */
export function GlassToaster({
  maxVisible = 2,
  className = "",
  "aria-label": ariaLabel = "Notifications",
}: GlassToasterProps) {
  const [items, setItems] = useState<ToastItem[]>(() => toasts);

  useEffect(() => {
    const listener: Listener = (next) => setItems(next);
    listeners.add(listener);
    setItems(toasts.slice());
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const visible = items.slice(0, Math.max(1, maxVisible));
  if (visible.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className={`fixed inset-x-0 top-0 z-[200] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),14px)] pointer-events-none ${className}`}
    >
      {visible.map((item) => {
        const Icon =
          item.type === "success"
            ? CheckCircle2
            : item.type === "error"
              ? AlertCircle
              : item.type === "warning"
                ? AlertTriangle
                : Info;

        const iconTone =
          item.type === "success"
            ? "text-[#22c55e]"
            : item.type === "error"
              ? "text-rose-400"
              : item.type === "warning"
                ? "text-amber-400"
                : "text-white/75";

        return (
          <div
            key={item.id}
            className="flex w-fit max-w-[calc(100vw-32px)] items-center gap-2 rounded-full border border-white/12 bg-[#121215] px-4 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.85)]"
          >
            <Icon className={`h-4 w-4 shrink-0 ${iconTone}`} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium leading-tight text-white">
                {item.title}
              </div>
              {item.description ? (
                <div className="truncate text-[11px] leading-tight text-white/55">
                  {item.description}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

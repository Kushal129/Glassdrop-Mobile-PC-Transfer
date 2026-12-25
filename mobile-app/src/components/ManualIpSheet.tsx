import { X } from "lucide-react";
import { useState } from "react";

interface ManualIpSheetProps {
  open: boolean;
  defaultIp: string;
  defaultPort: number;
  connecting: boolean;
  onClose: () => void;
  onConnect: (ip: string, port: number) => Promise<boolean>;
}

export function ManualIpSheet({
  open,
  defaultIp,
  defaultPort,
  connecting,
  onClose,
  onConnect,
}: ManualIpSheetProps) {
  const [ip, setIp] = useState(defaultIp || "192.168.0.102");
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const trimmed = ip.trim();
    if (!trimmed) {
      setError("Enter a local IP address.");
      return;
    }
    const ok = await onConnect(trimmed, defaultPort);
    if (ok) {
      onClose();
    } else {
      setError("Couldn't reach GlassDrop on that address.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="oled-panel animate-fade-in-up w-full max-w-sm rounded-[28px] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-white/90">Connect via IP</h3>
            <p className="text-[12px] text-white/45">Optional fallback if auto-discovery misses</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-8 place-items-center rounded-full bg-white/8 text-white/60 transition hover:bg-white/14 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            inputMode="decimal"
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            placeholder="192.168.0.102"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/30 focus:border-[#22c55e]/55 focus:outline-none"
          />
          {error && <p className="text-[12px] text-rose-400/90">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-[13px] font-medium text-white/55 transition hover:text-white/85"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={connecting}
              className="rounded-full border border-white/15 bg-white/12 px-4 py-2 text-[13px] font-medium text-white transition hover:bg-white/18 disabled:opacity-50"
            >
              {connecting ? "Connecting…" : "Connect"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

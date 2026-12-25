import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Copy,
  ExternalLink,
  Laptop,
  Loader2,
  Smartphone,
} from "lucide-react";
import { useState } from "react";

import { Switch } from "@/components/liquid-glass/controls/Switch";
import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import { formatRelativeTime } from "@/lib/storage";
import type { ClipboardEntry, PCDevice } from "@/lib/types";

interface ClipboardViewProps {
  activePc: PCDevice | null;
  autoSync: boolean;
  onToggleAutoSync: (value: boolean) => void;
  phoneClip: string;
  pcClip: string;
  history: ClipboardEntry[];
  onPushClipboard: (customText?: string) => Promise<void>;
  onPullClipboard: () => Promise<void>;
  onOpenUrl: (url: string) => Promise<void>;
  onCopyLocal: (text: string) => Promise<void>;
}

function looksLikeUrl(text: string): boolean {
  const t = text.trim();
  return /^https?:\/\/\S+$/i.test(t) || /^www\.\S+\.\S+$/i.test(t);
}

export function ClipboardView({
  activePc,
  autoSync,
  onToggleAutoSync,
  phoneClip,
  pcClip,
  history,
  onPushClipboard,
  onPullClipboard,
  onOpenUrl,
  onCopyLocal,
}: ClipboardViewProps) {
  const [composer, setComposer] = useState("");
  const [pulling, setPulling] = useState(false);
  const [composerBusy, setComposerBusy] = useState<"copy" | "open" | null>(null);

  const handlePull = async () => {
    setPulling(true);
    try {
      await onPullClipboard();
    } finally {
      setPulling(false);
    }
  };

  const handleComposerCopy = async () => {
    const val = composer.trim();
    if (!val) return;
    setComposerBusy("copy");
    try {
      await onPushClipboard(val);
      setComposer("");
    } finally {
      setComposerBusy(null);
    }
  };

  const handleComposerOpen = async () => {
    const val = composer.trim();
    if (!val) return;
    setComposerBusy("open");
    try {
      await onOpenUrl(val);
      setComposer("");
    } finally {
      setComposerBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Universal Clipboard Header Card */}
      <section className="oled-panel rounded-[28px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-tight text-white">
              Universal Clipboard
            </h2>
            <p className="mt-0.5 text-[12px] text-white/48">
              {autoSync && activePc?.online
                ? `Live sync with ${activePc.name}`
                : autoSync
                  ? "Waiting for PC connection"
                  : "Manual push & pull mode"}
            </p>
          </div>
          <Switch
            checked={autoSync}
            onChange={onToggleAutoSync}
            label=""
            color="#22c55e"
            size="md"
          />
        </div>

        {/* Live Previews */}
        <div className="mt-4 grid gap-2.5">
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-white/45">
              <Laptop className="size-3.5 text-[#22c55e]" />
              <span>PC Clipboard</span>
            </div>
            <p className="line-clamp-2 break-words text-[13px] text-white/85">
              {pcClip || <span className="text-white/28">Empty or not synced yet</span>}
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-white/45">
              <Smartphone className="size-3.5 text-[#22c55e]" />
              <span>Phone Clipboard</span>
            </div>
            <p className="line-clamp-2 break-words text-[13px] text-white/85">
              {phoneClip || <span className="text-white/28">Tap Push or Pull to sync</span>}
            </p>
          </div>
        </div>

        {/* Action buttons */}
        <div className="mt-4 flex items-center gap-2.5">
          <GlassActionButton
            size="md"
            material="clear"
            surface="liquid"
            disabled={!activePc?.online}
            resetAfter={1400}
            pendingLabel="Pushing…"
            successLabel="Pushed"
            icon={<ArrowUpFromLine className="size-4" />}
            onAction={() => onPushClipboard()}
            className="flex-1 justify-between"
          >
            Push to PC
          </GlassActionButton>

          <button
            type="button"
            onClick={() => void handlePull()}
            disabled={!activePc?.online || pulling}
            className="oled-chip flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-semibold text-white/90 transition active:scale-[0.97] disabled:opacity-45"
          >
            {pulling ? (
              <Loader2 className="size-4 animate-spin text-[#22c55e]" />
            ) : (
              <ArrowDownToLine className="size-4 text-[#22c55e]" />
            )}
            <span>Pull</span>
          </button>
        </div>
      </section>

      {/* Composer Box */}
      <section className="oled-panel rounded-[28px] p-4">
        <p className="mb-2 text-[13px] font-semibold text-white/90">Send text or link</p>
        <textarea
          value={composer}
          onChange={(e) => setComposer(e.target.value)}
          placeholder="Type or paste a note, code snippet, or URL…"
          rows={3}
          className="w-full resize-none rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[13px] leading-relaxed text-white placeholder:text-white/28 focus:border-[#22c55e]/55 focus:outline-none"
        />
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => void handleComposerCopy()}
            disabled={!activePc?.online || !composer.trim() || composerBusy !== null}
            className="oled-chip flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[13px] font-medium text-white transition active:scale-[0.98] disabled:opacity-45"
          >
            <Copy className="size-3.5 text-[#22c55e]" />
            <span>{composerBusy === "copy" ? "Sending…" : "Copy to PC"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleComposerOpen()}
            disabled={!activePc?.online || !composer.trim() || composerBusy !== null}
            className={`oled-chip flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[13px] font-medium transition active:scale-[0.98] disabled:opacity-45 ${
              looksLikeUrl(composer) ? "border-[#22c55e]/40 bg-[#22c55e]/12 text-[#22c55e]" : "text-white/85"
            }`}
          >
            <ExternalLink className="size-3.5 text-white" />
            <span>{composerBusy === "open" ? "Opening…" : "Open on PC"}</span>
          </button>
        </div>
      </section>

      {/* Recent Clipboard History */}
      <section className="oled-panel rounded-[28px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-white/90">Recent</h3>
          <span className="text-[11px] text-white/40">{history.length} items</span>
        </div>

        {history.length === 0 ? (
          <p className="py-5 text-center text-[13px] text-white/35">
            Synced clipboard snippets will appear here.
          </p>
        ) : (
          <div className="space-y-2">
            {history.slice(0, 12).map((entry) => (
              <div
                key={entry.id}
                onClick={() => void onCopyLocal(entry.text)}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-3 py-2.5 transition active:scale-[0.99] hover:bg-white/[0.06]"
              >
                <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/[0.05]">
                  {entry.source === "pc" ? (
                    <Laptop className="size-3.5 text-[#22c55e]" />
                  ) : (
                    <Smartphone className="size-3.5 text-[#22c55e]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-white/88">{entry.text}</p>
                  <p className="text-[11px] text-white/40">
                    {entry.source === "pc" ? "From PC" : "From Phone"} ·{" "}
                    {formatRelativeTime(entry.timestamp)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onPushClipboard(entry.text);
                  }}
                  aria-label="Send to PC"
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/70 transition hover:bg-white/[0.12] hover:text-white"
                >
                  <ArrowUpFromLine className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

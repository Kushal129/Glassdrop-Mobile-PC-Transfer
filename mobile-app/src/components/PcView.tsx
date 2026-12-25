import {
  Camera,
  Download,
  File as FileIcon,
  FolderOpen,
  Loader2,
  Lock,
  Play,
  Power,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { RangeSlider } from "@/components/liquid-glass/controls/RangeSlider";
import { formatBytes, formatRelativeTime } from "@/lib/storage";
import type { DesktopFile, PCActionType, PCDevice, TransferItem } from "@/lib/types";

interface PcViewProps {
  activePc: PCDevice | null;
  transfers: TransferItem[];
  desktopFiles: DesktopFile[];
  loadingFiles: boolean;
  onPcAction: (action: PCActionType, label: string) => Promise<void>;
  onSetVolume: (level: number) => Promise<void>;
  onRefreshFiles: () => Promise<void>;
  onDownloadFile: (filename: string) => Promise<void>;
}

const QUICK_ACTIONS: Array<{
  id: PCActionType;
  label: string;
  subtitle: string;
  icon: typeof Camera;
  iconClass: string;
  badgeClass: string;
}> = [
  {
    id: "screenshot",
    label: "Screenshot",
    subtitle: "Save to Desktop",
    icon: Camera,
    iconClass: "text-[#22c55e]",
    badgeClass: "bg-[#22c55e]/12 border-[#22c55e]/20",
  },
  {
    id: "reveal_desktop",
    label: "Desktop",
    subtitle: "Open folder",
    icon: FolderOpen,
    iconClass: "text-white/90",
    badgeClass: "bg-white/[0.07] border-white/10",
  },
  {
    id: "media_play_pause",
    label: "Play / Pause",
    subtitle: "Media control",
    icon: Play,
    iconClass: "text-[#22c55e]",
    badgeClass: "bg-[#22c55e]/12 border-[#22c55e]/20",
  },
  {
    id: "lock",
    label: "Lock PC",
    subtitle: "Lock screen",
    icon: Lock,
    iconClass: "text-rose-400",
    badgeClass: "bg-rose-500/12 border-rose-400/20",
  },
];

export function PcView({
  activePc,
  transfers,
  desktopFiles,
  loadingFiles,
  onPcAction,
  onSetVolume,
  onRefreshFiles,
  onDownloadFile,
}: PcViewProps) {
  const [busyAction, setBusyAction] = useState<PCActionType | null>(null);
  const [downloadingName, setDownloadingName] = useState<string | null>(null);
  const [volume, setVolume] = useState<number>(60);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [confirmShutdown, setConfirmShutdown] = useState<boolean>(false);
  const volTimerRef = useRef<number | null>(null);
  const shutdownTimerRef = useRef<number | null>(null);

  const isOnline = Boolean(activePc?.online);

  useEffect(() => {
    return () => {
      if (volTimerRef.current !== null) window.clearTimeout(volTimerRef.current);
      if (shutdownTimerRef.current !== null) window.clearTimeout(shutdownTimerRef.current);
    };
  }, []);

  const handleVolumeChange = (next: number) => {
    setVolume(next);
    if (isMuted && next > 0) setIsMuted(false);
    if (volTimerRef.current !== null) window.clearTimeout(volTimerRef.current);
    volTimerRef.current = window.setTimeout(() => {
      if (isOnline) void onSetVolume(next);
    }, 220);
  };

  const runAction = async (id: PCActionType, label: string) => {
    setBusyAction(id);
    try {
      await onPcAction(id, label);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleMute = async () => {
    if (!isOnline || busyAction === "volume_mute") return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    await runAction("volume_mute", nextMuted ? "Muted" : "Unmuted");
  };

  const handlePowerOff = async () => {
    if (!isOnline || busyAction === "shutdown") return;
    if (!confirmShutdown) {
      setConfirmShutdown(true);
      if (shutdownTimerRef.current !== null) window.clearTimeout(shutdownTimerRef.current);
      shutdownTimerRef.current = window.setTimeout(() => {
        setConfirmShutdown(false);
        shutdownTimerRef.current = null;
      }, 4000);
      return;
    }
    if (shutdownTimerRef.current !== null) {
      window.clearTimeout(shutdownTimerRef.current);
      shutdownTimerRef.current = null;
    }
    setConfirmShutdown(false);
    await runAction("shutdown", "Power Off");
  };

  const handleDownload = async (name: string) => {
    setDownloadingName(name);
    try {
      await onDownloadFile(name);
    } finally {
      setDownloadingName(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Audio Control Card */}
      <section className="oled-panel relative z-10 overflow-visible rounded-[28px] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`grid size-9 place-items-center rounded-xl border transition-colors ${
                isMuted
                  ? "border-amber-400/25 bg-amber-400/12 text-amber-300"
                  : "border-[#22c55e]/20 bg-[#22c55e]/12 text-[#22c55e]"
              }`}
            >
              {isMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </div>
            <div>
              <h2 className="text-[15px] font-semibold leading-tight tracking-tight text-white">
                Audio
              </h2>
              <p className="text-[11px] leading-tight text-white/45">
                {!isOnline ? "PC offline" : isMuted ? "Output muted" : activePc?.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!isOnline || busyAction === "volume_mute"}
            onClick={() => void handleToggleMute()}
            aria-pressed={isMuted}
            aria-label={isMuted ? "Unmute PC audio" : "Mute PC audio"}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition active:scale-95 disabled:opacity-40 ${
              isMuted
                ? "border-amber-400/35 bg-amber-400/15 text-amber-200"
                : "border-white/10 bg-white/[0.06] text-white/80 hover:bg-white/[0.1]"
            }`}
          >
            {busyAction === "volume_mute" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : isMuted ? (
              <VolumeX className="size-3.5" />
            ) : (
              <Volume2 className="size-3.5" />
            )}
            <span>{isMuted ? "Muted" : "Mute"}</span>
          </button>
        </div>

        <div
          aria-disabled={!isOnline}
          className={`overflow-visible rounded-2xl border border-white/8 bg-white/[0.03] px-3.5 pt-3 pb-3.5 transition-opacity ${
            isOnline ? "" : "pointer-events-none opacity-45"
          }`}
        >
          <RangeSlider
            value={volume}
            onChange={handleVolumeChange}
            min={0}
            max={100}
            step={2}
            label="Volume"
            color="#22c55e"
            theme="dark"
            size="md"
            showValue={true}
            lensScale={0.82}
          />
        </div>
      </section>

      {/* Balanced 2x2 Quick Actions Grid */}
      <section className="oled-panel rounded-[28px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[14px] font-semibold tracking-tight text-white/95">Quick Actions</h3>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
              isOnline ? "text-[#22c55e]" : "text-white/40"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                isOnline ? "bg-[#22c55e]" : "bg-white/25"
              }`}
            />
            {isOnline ? "Ready" : "Offline"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {QUICK_ACTIONS.map(({ id, label, subtitle, icon: Icon, iconClass, badgeClass }) => {
            const isBusy = busyAction === id;
            return (
              <button
                key={id}
                type="button"
                disabled={!isOnline || isBusy}
                onClick={() => void runAction(id, label)}
                className="oled-chip flex items-center gap-3 rounded-2xl p-3.5 text-left transition active:scale-[0.97] disabled:opacity-40"
              >
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-xl border ${badgeClass}`}
                >
                  {isBusy ? (
                    <Loader2 className={`size-4 animate-spin ${iconClass}`} />
                  ) : (
                    <Icon className={`size-[18px] ${iconClass}`} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold leading-tight text-white/95">
                    {label}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] leading-tight text-white/45">
                    {subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!isOnline || busyAction === "shutdown"}
          onClick={() => void handlePowerOff()}
          aria-label={confirmShutdown ? "Tap again to confirm PC shutdown" : "Power off PC"}
          className={`mt-2.5 flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.98] disabled:opacity-40 ${
            confirmShutdown
              ? "border-rose-500/60 bg-rose-500/15 shadow-[0_0_20px_rgba(244,63,94,0.18)]"
              : "oled-chip border-white/8"
          }`}
        >
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-xl border transition-colors ${
              confirmShutdown
                ? "border-rose-400/50 bg-rose-500/25"
                : "border-rose-400/20 bg-rose-500/12"
            }`}
          >
            {busyAction === "shutdown" ? (
              <Loader2 className="size-4 animate-spin text-rose-400" />
            ) : (
              <Power className={`size-[18px] ${confirmShutdown ? "text-rose-200" : "text-rose-400"}`} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={`block truncate text-[13px] font-semibold leading-tight ${
                confirmShutdown ? "text-rose-100" : "text-white/95"
              }`}
            >
              {confirmShutdown ? "Tap to confirm" : "Power Off"}
            </span>
            <span
              className={`mt-0.5 block truncate text-[11px] leading-tight ${
                confirmShutdown ? "text-rose-200/75" : "text-white/45"
              }`}
            >
              {confirmShutdown ? "Shuts down PC in 15s (cancels in 4s)" : "Shut down PC (15s delay)"}
            </span>
          </span>
        </button>
      </section>

      {/* Desktop Files (One-tap download to phone) */}
      <section className="oled-panel rounded-[28px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-[14px] font-semibold text-white/95">Desktop Files</h3>
            <p className="text-[11px] text-white/45">Tap to save on your phone</p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshFiles()}
            disabled={!isOnline || loadingFiles}
            aria-label="Refresh desktop files"
            className="oled-chip grid size-8 place-items-center rounded-full text-white/75 transition active:scale-95 disabled:opacity-40"
          >
            <RefreshCw className={`size-3.5 ${loadingFiles ? "animate-spin" : ""}`} />
          </button>
        </div>

        {desktopFiles.length === 0 ? (
          <p className="py-5 text-center text-[13px] text-white/35">
            {isOnline
              ? "No files found on PC Desktop yet."
              : "Connect to your PC to browse Desktop files."}
          </p>
        ) : (
          <div className="space-y-2">
            {desktopFiles.slice(0, 18).map((file) => {
              const isDownloading = downloadingName === file.name;
              return (
                <div
                  key={file.name}
                  className="flex items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-3 py-2.5"
                >
                  <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#22c55e]/15 bg-[#22c55e]/10">
                    <FileIcon className="size-4 text-[#22c55e]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-white/90">{file.name}</p>
                    <p className="text-[11px] text-white/45">{formatBytes(file.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDownload(file.name)}
                    disabled={isDownloading}
                    aria-label={`Download ${file.name}`}
                    className="oled-chip grid size-8 shrink-0 place-items-center rounded-full text-[#22c55e] transition active:scale-90 disabled:opacity-45"
                  >
                    {isDownloading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Transfers */}
      <section className="oled-panel rounded-[28px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-white/95">Recent Transfers</h3>
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-white/50">
            {transfers.length}
          </span>
        </div>

        {transfers.length === 0 ? (
          <p className="py-5 text-center text-[13px] text-white/35">
            Files sent to PC Desktop will show here.
          </p>
        ) : (
          <div className="space-y-2">
            {transfers.slice(0, 20).map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-3 py-2.5"
              >
                <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#22c55e]/15 bg-[#22c55e]/10">
                  <FileIcon className="size-4 text-[#22c55e]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-white/90">{item.filename}</p>
                  <p className="text-[11px] text-white/45">
                    {formatBytes(item.size)} · {formatRelativeTime(item.timestamp)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    item.status === "sent"
                      ? "bg-[#22c55e]/14 text-[#22c55e]"
                      : item.status === "error"
                        ? "bg-rose-400/12 text-rose-300"
                        : "bg-amber-400/12 text-amber-300"
                  }`}
                >
                  {item.status === "sent" ? "Sent" : item.status === "error" ? "Failed" : "Sending"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

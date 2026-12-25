import {
  Clipboard,
  File as FileIcon,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  Send,
  X,
} from "lucide-react";
import { useRef, useState } from "react";

import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import { formatBytes } from "@/lib/storage";
import type { PCDevice, SelectedLocalFile } from "@/lib/types";

interface DropViewProps {
  activePc: PCDevice | null;
  discovering: boolean;
  selectedFiles: SelectedLocalFile[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveFile: (id: string) => void;
  onClearFiles: () => void;
  onSendFiles: () => Promise<void>;
  onSendClipboard: () => Promise<void>;
  onOpenUrl: (url: string) => Promise<void>;
  onRescan: () => Promise<void>;
  resetKey: number;
}

export function DropView({
  activePc,
  discovering,
  selectedFiles,
  onAddFiles,
  onRemoveFile,
  onClearFiles,
  onSendFiles,
  onSendClipboard,
  onOpenUrl,
  onRescan,
  resetKey,
}: DropViewProps) {
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlText, setUrlText] = useState("");
  const [sendingClip, setSendingClip] = useState(false);
  const [sendingUrl, setSendingUrl] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const totalSize = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  const canSend = Boolean(activePc && activePc.online && selectedFiles.length > 0);

  const handleQuickClip = async () => {
    setSendingClip(true);
    try {
      await onSendClipboard();
    } finally {
      setSendingClip(false);
    }
  };

  const handleQuickUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlText.trim();
    if (!cleaned) return;
    setSendingUrl(true);
    try {
      await onOpenUrl(cleaned);
      setUrlText("");
      setUrlOpen(false);
    } finally {
      setSendingUrl(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hidden file pickers */}
      <input
        ref={mediaInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onAddFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onAddFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Minimal Pure OLED Connection Chip */}
      <div className="flex items-center justify-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black px-3.5 py-1.5">
          <span
            className={`size-1.5 shrink-0 rounded-full ${
              activePc?.online
                ? "bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.8)]"
                : discovering
                  ? "animate-pulse bg-amber-400"
                  : "bg-white/30"
            }`}
          />
          <span className="max-w-[180px] truncate text-[12px] font-medium text-white/85">
            {activePc?.online
              ? activePc.name
              : discovering
                ? "Scanning…"
                : "Offline"}
          </span>
          {!activePc?.online && (
            <button
              type="button"
              onClick={() => void onRescan()}
              disabled={discovering}
              className="ml-0.5 rounded-full border border-white/12 px-2 py-0.5 text-[11px] font-medium text-white/70 transition hover:border-white/25 hover:text-white active:scale-95 disabled:opacity-45"
            >
              {discovering ? "…" : "Scan"}
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive Drop Zone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) onAddFiles(e.dataTransfer.files);
        }}
        className={`oled-panel relative overflow-hidden rounded-[28px] p-4 transition duration-200 ${
          isDragging ? "border-[#22c55e]/55 bg-[#22c55e]/8 scale-[1.01]" : ""
        }`}
      >
        {selectedFiles.length === 0 ? (
          <div className="relative flex flex-col items-center py-3 text-center">
            <div className="mb-3 grid size-13 place-items-center rounded-[18px] border border-white/14 bg-gradient-to-b from-white/12 to-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <Send className="size-6 text-[#22c55e]" />
            </div>
            <h2 className="text-[17px] font-semibold tracking-tight text-white">
              Drop straight to Desktop
            </h2>
            <p className="mt-1 max-w-[260px] text-[12px] leading-snug text-white/50">
              Full-quality photos, videos &amp; files land directly on your PC.
            </p>

            <div className="mt-4 grid w-full grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="oled-chip flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-[13px] font-medium text-white transition active:scale-[0.98]"
              >
                <ImageIcon className="size-4 text-[#22c55e]" />
                <span>Photos & Video</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="oled-chip flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-[13px] font-medium text-white transition active:scale-[0.98]"
              >
                <FolderOpen className="size-4 text-white/85" />
                <span>Any File</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[14px] font-semibold text-white">
                  {selectedFiles.length} {selectedFiles.length === 1 ? "item" : "items"} ready
                </p>
                <p className="text-[12px] text-white/48">{formatBytes(totalSize)} · Original quality</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  aria-label="Add more photos or files"
                  className="oled-chip grid size-8 place-items-center rounded-full text-white/80 transition active:scale-95"
                >
                  <Plus className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={onClearFiles}
                  className="rounded-full px-2.5 py-1 text-[12px] font-medium text-white/50 transition hover:text-white/85"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Thumbnail / File preview grid */}
            <div className="grid grid-cols-3 gap-2">
              {selectedFiles.map((item) => (
                <div
                  key={item.id}
                  className="group relative aspect-square overflow-hidden rounded-2xl border border-white/12 bg-white/[0.05]"
                >
                  {item.previewUrl ? (
                    item.mimeType.startsWith("video/") ? (
                      <video
                        src={item.previewUrl}
                        muted
                        playsInline
                        className="size-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="size-full object-cover"
                      />
                    )
                  ) : (
                    <div className="flex size-full flex-col items-center justify-center p-2 text-center">
                      <FileIcon className="mb-1.5 size-6 text-white/85" />
                      <span className="line-clamp-2 w-full text-[10px] leading-tight text-white/75">
                        {item.name}
                      </span>
                    </div>
                  )}

                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[9px] font-medium text-white/90 backdrop-blur-md">
                    {formatBytes(item.size)}
                  </span>

                  <button
                    type="button"
                    onClick={() => onRemoveFile(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-black/65 text-white/85 backdrop-blur-md transition active:scale-90"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add more row */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/8 bg-white/[0.03] py-2 text-[12px] font-medium text-white/70 transition hover:bg-white/[0.07]"
              >
                <ImageIcon className="size-3.5 text-[#22c55e]" />
                <span>Add Photos</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/8 bg-white/[0.03] py-2 text-[12px] font-medium text-white/70 transition hover:bg-white/[0.07]"
              >
                <FolderOpen className="size-3.5 text-white/85" />
                <span>Add Files</span>
              </button>
            </div>
          </div>
        )}

        {/* Prominent Liquid Glass Action Button with Wave Sweep */}
        <div className="relative mt-4 flex justify-center">
          <GlassActionButton
            size="lg"
            material="clear"
            surface="liquid"
            disabled={!canSend}
            resetAfter={1800}
            resetKey={resetKey}
            pendingLabel="Sending…"
            successLabel="Sent!"
            errorLabel="Retry"
            onAction={onSendFiles}
            sweep={{
              from: "center",
              colors: ["#14532d", "#16a34a", "#22c55e", "#ffffff"],
            }}
            className="w-full"
          >
            {selectedFiles.length > 0
              ? `Send (${selectedFiles.length})`
              : "Send to PC"}
          </GlassActionButton>
        </div>
      </section>

      {/* Quick Strip */}
      <section className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleQuickClip()}
            disabled={!activePc?.online || sendingClip}
            className="oled-chip flex items-center justify-center gap-2 rounded-2xl px-3.5 py-3 text-[13px] font-medium text-white/90 transition active:scale-[0.98] disabled:opacity-45"
          >
            {sendingClip ? (
              <Loader2 className="size-4 animate-spin text-[#22c55e]" />
            ) : (
              <Clipboard className="size-4 text-[#22c55e]" />
            )}
            <span>Send Clipboard</span>
          </button>

          <button
            type="button"
            onClick={() => setUrlOpen((v) => !v)}
            disabled={!activePc?.online}
            className="oled-chip flex items-center justify-center gap-2 rounded-2xl px-3.5 py-3 text-[13px] font-medium text-white/90 transition active:scale-[0.98] disabled:opacity-45"
          >
            <Globe className="size-4 text-white" />
            <span>Open URL on PC</span>
          </button>
        </div>

        {urlOpen && (
          <form
            onSubmit={handleQuickUrl}
            className="oled-panel animate-fade-in-up flex items-center gap-2 rounded-2xl p-2"
          >
            <input
              type="text"
              inputMode="url"
              value={urlText}
              onChange={(e) => setUrlText(e.target.value)}
              placeholder="https://example.com"
              autoFocus
              className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-[13px] text-white placeholder:text-white/30 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingUrl || !urlText.trim()}
              className="shrink-0 rounded-xl border border-white/15 bg-white/12 px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-white/20 disabled:opacity-45"
            >
              {sendingUrl ? "…" : "Open"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

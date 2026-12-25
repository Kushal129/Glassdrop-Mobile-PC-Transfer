import {
  Clipboard,
  FolderOpen,
  Laptop,
  MoreHorizontal,
  RefreshCw,
  Send,
  Settings,
  Wifi,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { AuroraBackground } from "@/components/AuroraBackground";
import { ClipboardView } from "@/components/ClipboardView";
import { DropView } from "@/components/DropView";
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuSeparator,
  GlassMenuTrigger,
} from "@/components/liquid-glass/glass-menu";
import { GlassTabBar, GlassTabBarPanel } from "@/components/liquid-glass/glass-tab-bar";
import { GlassToaster, toast } from "@/components/liquid-glass/glass-toast";
import { ManualIpSheet } from "@/components/ManualIpSheet";
import { ParticleRadar } from "@/components/ParticleRadar";
import { PcView } from "@/components/PcView";
import { SettingsView } from "@/components/SettingsView";
import { bridge, DEFAULT_PORT } from "@/lib/bridge";
import { storage } from "@/lib/storage";
import { playConnectSweep } from "@/lib/sweep-fx";
import type {
  AppSettings,
  ClipboardEntry,
  DesktopFile,
  PCActionType,
  PCDevice,
  SelectedLocalFile,
  TabId,
  TransferItem,
} from "@/lib/types";

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function base64ToFile(base64: string, name: string, mimeType = "application/octet-stream"): File {
  const clean = base64.includes(",") ? base64.split(",")[1] : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], name, { type: mimeType });
}

export default function App() {
  const [tab, setTab] = useState<TabId>("drop");
  const [settings, setSettings] = useState<AppSettings>(() => storage.getSettings());
  const [devices, setDevices] = useState<PCDevice[]>(() => storage.getKnownPCs());
  const [activePc, setActivePc] = useState<PCDevice | null>(() => storage.getLastPC());
  const [discovering, setDiscovering] = useState(false);
  const [connectingManual, setConnectingManual] = useState(false);
  const [manualSheetOpen, setManualSheetOpen] = useState(false);
  const [enteredApp, setEnteredApp] = useState<boolean>(
    () => storage.isPaired() && Boolean(storage.getLastPC())
  );

  const [selectedFiles, setSelectedFiles] = useState<SelectedLocalFile[]>([]);
  const [transfers, setTransfers] = useState<TransferItem[]>(() => storage.getTransfers());
  const [desktopFiles, setDesktopFiles] = useState<DesktopFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const [phoneClip, setPhoneClip] = useState("");
  const [pcClip, setPcClip] = useState("");
  const [clipHistory, setClipHistory] = useState<ClipboardEntry[]>(() =>
    storage.getClipboardHistory()
  );

  const [sendResetKey, setSendResetKey] = useState(0);
  const lastAutoPushedRef = useRef("");
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const haptic = useCallback(
    (style: "light" | "medium" | "heavy" | "success" | "warning" = "light") => {
      if (settingsRef.current.haptics) {
        void bridge.haptic(style);
      }
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      storage.saveSettings(next);
      return next;
    });
    if (patch.autoSyncClipboard !== undefined) {
      toast(patch.autoSyncClipboard ? "Auto-sync enabled" : "Auto-sync paused");
    } else if (patch.revealOnDesktop !== undefined) {
      toast(patch.revealOnDesktop ? "Reveal on Desktop ON" : "Reveal on Desktop OFF");
    } else if (patch.showPcToast !== undefined) {
      toast(patch.showPcToast ? "PC notifications ON" : "PC notifications OFF");
    } else if (patch.haptics !== undefined) {
      toast(patch.haptics ? "Haptics ON" : "Haptics OFF");
    }
  }, []);

  const recordClipboard = useCallback((text: string, source: "phone" | "pc") => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (source === "pc") setPcClip(text);
    else setPhoneClip(text);

    setClipHistory((prev) => {
      const deduped = prev.filter((e) => e.text !== text);
      const next: ClipboardEntry[] = [
        { id: makeId(), text, source, timestamp: Date.now() },
        ...deduped,
      ].slice(0, 40);
      storage.saveClipboardHistory(next);
      return next;
    });
  }, []);

  const mergeDevices = useCallback((incoming: PCDevice[]) => {
    setDevices((prev) => {
      const map = new Map<string, PCDevice>();
      for (const p of prev) map.set(`${p.ip}:${p.port}`, { ...p, online: false });
      for (const p of incoming) map.set(`${p.ip}:${p.port}`, p);
      const merged = Array.from(map.values()).sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        
  return (a.latencyMs ?? 999) - (b.latencyMs ?? 999);
      });
      storage.saveKnownPCs(merged);
      return merged;
    });
  }, []);

  const selectPc = useCallback(
    (pc: PCDevice) => {
      setActivePc(pc);
      storage.saveLastPC(pc);
      updateSettings({ lastPcIp: pc.ip, lastPcPort: pc.port });
      haptic("light");
    },
    [haptic, updateSettings]
  );

  const refreshDesktopFiles = useCallback(async (pc?: PCDevice | null) => {
    const target = pc ?? activePc;
    if (!target?.online) return;
    setLoadingFiles(true);
    try {
      const files = await bridge.getDesktopFiles(target);
      setDesktopFiles(files);
    } catch {
      // ignore
    } finally {
      setLoadingFiles(false);
    }
  }, [activePc]);

  const rescan = useCallback(async () => {
    setDiscovering(true);
    try {
      const found = await bridge.discoverPCs(
        settingsRef.current.lastPcIp,
        settingsRef.current.lastPcPort
      );
      if (found.length > 0) {
        mergeDevices(found);
        setActivePc((current) => {
          const match = current && found.find((d) => d.ip === current.ip && d.port === current.port);
          const chosen = match || found[0];
          storage.saveLastPC(chosen);
          updateSettings({ lastPcIp: chosen.ip, lastPcPort: chosen.port });
          return chosen;
        });
      } else {
        setActivePc((prev) => (prev ? { ...prev, online: false } : null));
      }
    } finally {
      setDiscovering(false);
    }
  }, [mergeDevices, updateSettings]);

  const connectAndEnterApp = useCallback(
    (pc: PCDevice) => {
      selectPc(pc);
      storage.setPaired(true);
      haptic("success");
      playConnectSweep(() => {
        setEnteredApp(true);
        setTab("drop");
      });
      toast.success(`Connected to ${pc.name}`, { description: pc.ip });
    },
    [haptic, selectPc]
  );

  const connectManualIp = useCallback(
    async (ip: string, port = DEFAULT_PORT): Promise<boolean> => {
      setConnectingManual(true);
      try {
        const pc = await bridge.ping(ip, port);
        if (!pc) return false;
        mergeDevices([pc]);
        connectAndEnterApp(pc);
        return true;
      } finally {
        setConnectingManual(false);
      }
    },
    [connectAndEnterApp, mergeDevices]
  );

  // Initial PC discovery
  useEffect(() => {
    void rescan();
  }, [rescan]);

  // WebSocket live connection when active PC changes (keyed on stable identity)
  const activePcId = activePc?.id ?? "";
  const activePcIp = activePc?.ip ?? "";
  const activePcPort = activePc?.port ?? 47474;
  const activePcOnline = Boolean(activePc?.online);
  const activePcName = activePc?.name ?? "PC";

  useEffect(() => {
    if (!activePcOnline || !activePcIp) {
      bridge.disconnectWebSocket();
      return;
    }

    const pcSnapshot: PCDevice = {
      id: activePcId,
      name: activePcName,
      ip: activePcIp,
      port: activePcPort,
      online: true,
      lastSeen: Date.now(),
    };

    bridge.connectWebSocket(pcSnapshot, {
      onOpen: () => {
        void bridge.getHistory(pcSnapshot).then((items) => {
          if (items.length > 0) {
            setTransfers(items);
            storage.saveTransfers(items);
          }
        });
        void refreshDesktopFiles(pcSnapshot);
      },
      onClipboard: (text, _timestamp, source) => {
        if (source === "mobile") return;
        setPcClip(text);
        recordClipboard(text, "pc");
        if (settingsRef.current.autoSyncClipboard) {
          void bridge.writeClipboard(text).then((ok) => {
            if (ok) {
              setPhoneClip(text);
              lastAutoPushedRef.current = text;
            }
          });
        }
      },
      onFileReceived: (item) => {
        if (!item.filename) return;
        const entry: TransferItem = {
          id: item.id || makeId(),
          filename: item.filename,
          size: item.size || 0,
          direction: item.direction || "phone_to_pc",
          status: "sent",
          timestamp: item.timestamp || Date.now(),
          pcName: activePcName,
        };
        setTransfers((prev) => {
          const next = [entry, ...prev.filter((x) => x.id !== entry.id)].slice(0, 60);
          storage.saveTransfers(next);
          return next;
        });
      },
      onHistory: (items) => {
        if (Array.isArray(items)) {
          const normalized = items
            .filter((x) => Boolean(x?.filename))
            .map((x, idx) => ({
              ...x,
              id: x.id || `ws-${x.timestamp || 0}-${idx}`,
              direction: x.direction || "phone_to_pc",
              status: x.status || "sent",
            }));
          setTransfers(normalized);
          storage.saveTransfers(normalized);
        }
      },
    });

    
  return () => {
      bridge.disconnectWebSocket();
    };
  }, [activePcId, activePcIp, activePcPort, activePcOnline, activePcName, recordClipboard, refreshDesktopFiles]);

  const addLocalFiles = useCallback(
    (incoming: FileList | File[]) => {
      const list = Array.from(incoming);
      if (list.length === 0) return;
      const mapped: SelectedLocalFile[] = list.map((file) => {
        const isMedia = file.type.startsWith("image/") || file.type.startsWith("video/");
        return {
          id: makeId(),
          file,
          name: file.name || `item-${Date.now()}`,
          size: file.size,
          mimeType: file.type || "application/octet-stream",
          previewUrl: isMedia ? URL.createObjectURL(file) : undefined,
          isMedia,
        };
      });
      setSelectedFiles((prev) => [...prev, ...mapped]);
      haptic("light");
    },
    [haptic]
  );

  const removeLocalFile = useCallback((id: string) => {
    setSelectedFiles((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  }, []);

  const clearLocalFiles = useCallback(() => {
    setSelectedFiles((prev) => {
      prev.forEach((f) => {
        if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      });
      return [];
    });
  }, []);

  // Check for Android Share Sheet payload (from Capacitor GlassDropNative)
  const checkPendingShare = useCallback(async () => {
    const payload = await bridge.getPendingShare();
    if (!payload) return;

    if ((payload.type === "file" || payload.type === "files") && payload.files?.length) {
      const converted: File[] = [];
      for (const f of payload.files) {
        if (f.base64) {
          converted.push(base64ToFile(f.base64, f.name, f.mimeType));
        }
      }
      if (converted.length > 0) {
        addLocalFiles(converted);
        setTab("drop");
        toast("Ready to send", { description: `${converted.length} shared item(s)` });
      }
      await bridge.clearPendingShare();
    } else if (payload.type === "url" && payload.url) {
      setTab("clipboard");
      if (!activePc?.online) return;
      recordClipboard(payload.url, "phone");
      await bridge.openUrl(activePc, payload.url);
      toast.success("Opened URL on PC", { description: payload.url });
      await bridge.clearPendingShare();
    } else if (payload.type === "text" && payload.text) {
      if (!activePc?.online) return;
      recordClipboard(payload.text, "phone");
      await bridge.setClipboard(activePc, payload.text, settingsRef.current.showPcToast);
      toast.success("Sent shared text to PC");
      await bridge.clearPendingShare();
    } else {
      await bridge.clearPendingShare();
    }
  }, [activePc, addLocalFiles, recordClipboard]);

  useEffect(() => {
    void checkPendingShare();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkPendingShare();
        if (settingsRef.current.autoSyncClipboard && activePc?.online) {
          void bridge.readClipboard().then((text) => {
            if (text && text !== lastAutoPushedRef.current) {
              lastAutoPushedRef.current = text;
              setPhoneClip(text);
              void bridge.setClipboard(activePc, text, false).then((ok) => {
                if (ok) recordClipboard(text, "phone");
              });
            }
          });
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [activePc, checkPendingShare, recordClipboard]);

  const handleSendFiles = useCallback(async () => {
    if (!activePc?.online) {
      toast.error("PC not connected");
      throw new Error("PC not connected");
    }
    if (selectedFiles.length === 0) {
      toast("Select a photo or file first");
      throw new Error("No files selected");
    }

    const toSend = [...selectedFiles];
    const sentItems: TransferItem[] = [];

    void bridge.requestNotificationPermission();

    try {
      for (let i = 0; i < toSend.length; i += 1) {
        const item = toSend[i];
        void bridge.notifyTransfer({
          id: 9001,
          title: "Sending to PC Desktopâ€¦",
          body: `${item.name} (${i + 1}/${toSend.length})`,
          progress: Math.round((i / toSend.length) * 100),
          ongoing: true,
          status: "progress",
        });

        const result = await bridge.uploadFile(activePc, item.file, {
          revealOnDesktop: settingsRef.current.revealOnDesktop,
          showToast: settingsRef.current.showPcToast,
        });
        sentItems.push({
          id: makeId(),
          filename: result.filename || item.name,
          size: item.size,
          mimeType: item.mimeType,
          direction: "phone_to_pc",
          status: "sent",
          timestamp: Date.now(),
          pcName: activePc.name,
          savedPath: result.savedPath,
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not send files";
      void bridge.notifyTransfer({
        id: 9001,
        title: "Transfer failed",
        body: message,
        ongoing: false,
        status: "error",
      });
      throw err;
    }

    setTransfers((prev) => {
      const next = [...sentItems, ...prev].slice(0, 60);
      storage.saveTransfers(next);
      return next;
    });

    const successBody =
      sentItems.length === 1
        ? sentItems[0].filename
        : `${sentItems.length} files landed on ${activePc.name}`;

    clearLocalFiles();
    haptic("success");
    void bridge.notifyTransfer({
      id: 9001,
      title: "Sent to PC Desktop",
      body: successBody,
      ongoing: false,
      status: "success",
    });
    toast.success("Sent to PC Desktop", {
      description: successBody,
    });
    window.setTimeout(() => setSendResetKey((k) => k + 1), 1900);
    void refreshDesktopFiles(activePc);
  }, [activePc, clearLocalFiles, haptic, refreshDesktopFiles, selectedFiles]);

  const handlePushClipboard = useCallback(
    async (customText?: string) => {
      if (!activePc?.online) {
        toast.error("PC not connected");
        throw new Error("PC not connected");
      }
      const text = customText ?? (await bridge.readClipboard());
      if (!text.trim()) {
        toast("Clipboard is empty");
        throw new Error("Clipboard empty");
      }

      const ok = await bridge.setClipboard(activePc, text, settingsRef.current.showPcToast);
      if (!ok) {
        toast.error("Couldn't send clipboard to PC");
        throw new Error("Failed");
      }

      lastAutoPushedRef.current = text;
      recordClipboard(text, "phone");
      setPcClip(text);
      haptic("success");

      // Trigger instant 60 FPS emerald-white sweep wave on clipboard push success
      playConnectSweep(() => {});

      void bridge.notifyTransfer({
        id: 9002,
        title: "Clipboard synced to PC",
        body: text.length > 64 ? `${text.slice(0, 64)}…` : text,
        ongoing: false,
        status: "success",
      });

      toast.success("Sent to PC Desktop", {
        description: text.length > 48 ? `${text.slice(0, 48)}â€¦` : text,
      });
    },
    [activePc, haptic, recordClipboard]
  );

  const handlePullClipboard = useCallback(async () => {
    if (!activePc?.online) {
      toast.error("PC not connected");
      return;
    }
    try {
      const text = await bridge.getClipboard(activePc);
      if (!text) {
        toast("PC clipboard is empty");
        return;
      }
      await bridge.writeClipboard(text);
      lastAutoPushedRef.current = text;
      recordClipboard(text, "pc");
      setPhoneClip(text);
      haptic("success");
      toast.success("Copied from PC", {
        description: text.length > 48 ? `${text.slice(0, 48)}â€¦` : text,
      });
    } catch {
      toast.error("Couldn't pull PC clipboard");
    }
  }, [activePc, haptic, recordClipboard]);

  const handleOpenUrl = useCallback(
    async (rawUrl: string) => {
      if (!activePc?.online) {
        toast.error("PC not connected");
        return;
      }
      const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      const ok = await bridge.openUrl(activePc, normalized);
      if (ok) {
        haptic("success");
        toast.success("Opened on PC", { description: normalized });
      } else {
        toast.error("Couldn't open URL on PC");
      }
    },
    [activePc, haptic]
  );

  const handleCopyLocal = useCallback(
    async (text: string) => {
      const ok = await bridge.writeClipboard(text);
      if (ok) {
        setPhoneClip(text);
        haptic("light");
        toast.success("Copied to phone");
      }
    },
    [haptic]
  );

  const handlePcAction = useCallback(
    async (action: PCActionType, label: string) => {
      if (!activePc?.online) {
        toast.error("PC not connected");
        return;
      }
      const res = await bridge.pcAction(activePc, action);
      if (res.ok) {
        haptic("medium");
        toast.success(label, { description: res.message || `Executed on ${activePc.name}` });
      } else {
        toast.error(`${label} failed`);
      }
    },
    [activePc, haptic]
  );

  const handleSetVolume = useCallback(
    async (level: number) => {
      if (!activePc?.online) return;
      const ok = await bridge.setPcVolume(activePc, level);
      if (ok) {
        haptic("light");
      } else {
        toast.error("Volume update failed");
      }
    },
    [activePc, haptic]
  );

  const handleDisconnect = useCallback(() => {
    bridge.disconnectWebSocket();
    storage.setPaired(false);
    setActivePc(null);
    setEnteredApp(false);
    haptic("medium");
    toast("Disconnected from PC");
  }, [haptic]);

  const handleDownloadFile = useCallback(
    async (filename: string) => {
      if (!activePc?.online) {
        toast.error("PC not connected");
        return;
      }
      const ok = await bridge.saveDownloadedFile(activePc, filename);
      if (ok) {
        haptic("success");
        toast.success("Downloading file", { description: filename });
      } else {
        toast.error("Download failed");
      }
    },
    [activePc, haptic]
  );

  // Step 1: Ultra-minimal Pure OLED Radar Discovery Screen (shown only before pairing)
  if (!enteredApp) {
    return (
      <div className="relative flex min-h-[100dvh] flex-col bg-black text-white">
        <GlassToaster side="top" align="center" title="GlassDrop" gather={false} />

        <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-between px-4 safe-top pb-[max(env(safe-area-inset-bottom),24px)]">
          {/* Top Brand Mark */}
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <div className="grid size-9 place-items-center overflow-hidden rounded-[12px] border border-[#22c55e]/30 bg-black shadow-[0_0_16px_rgba(34,197,94,0.2)]">
              <svg width="24" height="24" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="radarDrop" x1="16" y1="8" x2="48" y2="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#22c55e" />
                  </linearGradient>
                </defs>
                <path d="M32 6C32 6 14 27 14 40C14 49.941 22.059 58 32 58C41.941 58 50 49.941 50 40C50 27 32 6 32 6Z" fill="url(#radarDrop)" />
                <path d="M32 28L23 37H28.5V48H35.5V37H41L32 28Z" fill="#000000" />
              </svg>
            </div>
            <h1 className="text-[20px] font-semibold tracking-tight text-white">GlassDrop</h1>
          </div>

          {/* Center Radar Stage */}
          <div className="my-auto flex flex-col items-center py-6">
            <ParticleRadar
              variant="hero"
              devices={devices}
              activePc={activePc}
              discovering={discovering}
              onSelectPc={connectAndEnterApp}
              onRescan={() => void rescan()}
            />
          </div>

          {/* Subtle non-highlighted Manual IP link */}
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => setManualSheetOpen(true)}
              className="text-[12px] font-medium text-white/38 transition hover:text-white/65"
            >
              Connect via IP
            </button>
          </div>
        </main>

        <ManualIpSheet
          open={manualSheetOpen}
          defaultIp={settings.lastPcIp}
          defaultPort={settings.lastPcPort}
          connecting={connectingManual}
          onClose={() => setManualSheetOpen(false)}
          onConnect={connectManualIp}
        />
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] bg-black text-white">
      <AuroraBackground />

      <GlassToaster side="top" align="center" title="GlassDrop" gather={false} />

      <main className="relative z-10 mx-auto max-w-md px-3.5 safe-top safe-scroll-bottom">
        {/* Compact Top Header */}
        <header className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-[12px] border border-[#22c55e]/30 bg-black shadow-[0_0_16px_rgba(34,197,94,0.2)]">
              <svg width="24" height="24" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="hdrDrop" x1="16" y1="8" x2="48" y2="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#22c55e" />
                  </linearGradient>
                </defs>
                <path d="M32 6C32 6 14 27 14 40C14 49.941 22.059 58 32 58C41.941 58 50 49.941 50 40C50 27 32 6 32 6Z" fill="url(#hdrDrop)" />
                <path d="M32 28L23 37H28.5V48H35.5V37H41L32 28Z" fill="#000000" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[18px] leading-none font-semibold tracking-tight text-white">
                GlassDrop
              </h1>
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  className={`size-1.5 shrink-0 rounded-full ${
                    activePc?.online
                      ? "bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.8)]"
                      : discovering
                        ? "bg-amber-400 animate-pulse-soft"
                        : "bg-white/30"
                  }`}
                />
                <span className="truncate text-[11px] font-medium text-white/55">
                  {activePc?.online
                    ? activePc.name
                    : discovering
                      ? "Searchingâ€¦"
                      : "Offline"}
                </span>
              </div>
            </div>
          </div>

          {/* Liquid Glass Menu Button */}
          <GlassMenu surface="hybrid" tempo="quick">
            <GlassMenuTrigger
              aria-label="Quick menu"
              className="size-10 w-10 shrink-0 px-0!"
            >
              <MoreHorizontal className="size-4.5" />
            </GlassMenuTrigger>
            <GlassMenuContent side="bottom" align="end" sideOffset={8}>
              <GlassMenuItem
                onSelect={() => {
                  storage.setPaired(false);
                  playConnectSweep(() => setEnteredApp(false));
                }}
              >
                <Wifi className="size-4 text-[#22c55e]" />
                <span>Switch PC / Radar</span>
              </GlassMenuItem>
              <GlassMenuItem onSelect={() => void rescan()}>
                <RefreshCw className="size-4" />
                <span>Rescan PCs</span>
              </GlassMenuItem>
              <GlassMenuItem
                disabled={!activePc?.online}
                onSelect={() => void handlePcAction("reveal_desktop", "Open Desktop")}
              >
                <FolderOpen className="size-4" />
                <span>Open Desktop</span>
              </GlassMenuItem>
              <GlassMenuSeparator />
              <GlassMenuItem onSelect={() => setManualSheetOpen(true)}>
                <Wifi className="size-4 opacity-70" />
                <span>Connect via IP</span>
              </GlassMenuItem>
              <GlassMenuItem onSelect={() => setTab("settings")}>
                <Settings className="size-4" />
                <span>Settings</span>
              </GlassMenuItem>
            </GlassMenuContent>
          </GlassMenu>
        </header>

        {/* Floating Liquid Glass Tab Bar + Panels */}
        <GlassTabBar<TabId>
          aria-label="GlassDrop sections"
          value={tab}
          onValueChange={(next) => {
            setTab(next);
            haptic("light");
            if (next === "pc" && activePc?.online) {
              void refreshDesktopFiles(activePc);
            }
          }}
          surface="hybrid"
          className="fixed inset-x-0 z-40 mx-auto safe-bottom-bar"
          style={{ width: "min(400px, calc(100% - 28px))" }}
          items={[
            { value: "drop", label: "Drop", icon: <Send className="size-5!" /> },
            { value: "clipboard", label: "Clipboard", icon: <Clipboard className="size-5!" /> },
            { value: "pc", label: "PC", icon: <Laptop className="size-5!" /> },
            { value: "settings", label: "Settings", icon: <Settings className="size-5!" /> },
          ]}
        >
          <GlassTabBarPanel value="drop" className="outline-none">
            <DropView
              activePc={activePc}
              discovering={discovering}
              selectedFiles={selectedFiles}
              onAddFiles={addLocalFiles}
              onRemoveFile={removeLocalFile}
              onClearFiles={clearLocalFiles}
              onSendFiles={handleSendFiles}
              onSendClipboard={() => handlePushClipboard()}
              onOpenUrl={handleOpenUrl}
              onRescan={rescan}
              resetKey={sendResetKey}
            />
          </GlassTabBarPanel>

          <GlassTabBarPanel value="clipboard" className="outline-none">
            <ClipboardView
              activePc={activePc}
              autoSync={settings.autoSyncClipboard}
              onToggleAutoSync={(val) => updateSettings({ autoSyncClipboard: val })}
              phoneClip={phoneClip}
              pcClip={pcClip}
              history={clipHistory}
              onPushClipboard={handlePushClipboard}
              onPullClipboard={handlePullClipboard}
              onOpenUrl={handleOpenUrl}
              onCopyLocal={handleCopyLocal}
            />
          </GlassTabBarPanel>

          <GlassTabBarPanel value="pc" className="outline-none">
            <PcView
              activePc={activePc}
              transfers={transfers}
              desktopFiles={desktopFiles}
              loadingFiles={loadingFiles}
              onPcAction={handlePcAction}
              onSetVolume={handleSetVolume}
              onRefreshFiles={() => refreshDesktopFiles()}
              onDownloadFile={handleDownloadFile}
            />
          </GlassTabBarPanel>

          <GlassTabBarPanel value="settings" className="outline-none">
            <SettingsView
              settings={settings}
              devices={devices}
              activePc={activePc}
              discovering={discovering}
              connectingManual={connectingManual}
              onUpdateSettings={updateSettings}
              onSelectPc={selectPc}
              onDisconnect={handleDisconnect}
              onRescan={rescan}
              onConnectManualIp={connectManualIp}
            />
          </GlassTabBarPanel>
        </GlassTabBar>
      </main>

      <ManualIpSheet
        open={manualSheetOpen}
        defaultIp={settings.lastPcIp}
        defaultPort={settings.lastPcPort}
        connecting={connectingManual}
        onClose={() => setManualSheetOpen(false)}
        onConnect={connectManualIp}
      />
    </div>
  );
}

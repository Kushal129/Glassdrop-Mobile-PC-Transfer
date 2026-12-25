export interface PCDevice {
  id: string;
  name: string;
  ip: string;
  port: number;
  platform?: string;
  desktopPath?: string;
  online: boolean;
  latencyMs?: number;
  lastSeen: number;
}

export interface TransferItem {
  id: string;
  filename: string;
  size: number;
  mimeType?: string;
  direction: "phone_to_pc" | "pc_to_phone";
  status: "sending" | "sent" | "error";
  timestamp: number;
  pcName?: string;
  savedPath?: string;
}

export interface ClipboardEntry {
  id: string;
  text: string;
  source: "phone" | "pc";
  timestamp: number;
}

export interface DesktopFile {
  name: string;
  size: number;
  modified: number;
  isDirectory?: boolean;
  mimeType?: string;
}

export interface AppSettings {
  autoSyncClipboard: boolean;
  revealOnDesktop: boolean;
  showPcToast: boolean;
  haptics: boolean;
  lastPcIp: string;
  lastPcPort: number;
}

export interface SharedPayload {
  type: "text" | "url" | "file" | "files";
  text?: string;
  url?: string;
  files?: Array<{
    name: string;
    mimeType?: string;
    size?: number;
    base64?: string;
    uri?: string;
  }>;
}

export interface GlassDropNativePlugin {
  discoverPCs?: (opts?: { timeoutMs?: number }) => Promise<{ devices: Partial<PCDevice>[] }>;
  readClipboard?: () => Promise<{ text: string }>;
  writeClipboard?: (opts: { text: string }) => Promise<void>;
  getPendingShare?: () => Promise<{ payload: SharedPayload | null }>;
  clearPendingShare?: () => Promise<void>;
  saveDownloadedFile?: (opts: { url: string; filename: string }) => Promise<{ saved: boolean; path?: string }>;
  haptic?: (opts: { style?: "light" | "medium" | "heavy" | "success" | "warning" }) => Promise<void>;
  requestNotificationPermission?: () => Promise<{ granted: boolean }>;
  showTransferNotification?: (opts: {
    id: number;
    title: string;
    body: string;
    progress?: number; // 0..100 for in-progress, omit/undefined for indeterminate or complete
    ongoing?: boolean;
    status?: "progress" | "success" | "error";
  }) => Promise<void>;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        GlassDropNative?: GlassDropNativePlugin;
      };
    };
  }
}

export type PCActionType =
  | "screenshot"
  | "reveal_desktop"
  | "media_play_pause"
  | "volume_mute"
  | "volume_down"
  | "volume_up"
  | "lock"
  | "shutdown";

export interface SelectedLocalFile {
  id: string;
  file: File;
  name: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
  isMedia: boolean;
}

export type TabId = "drop" | "clipboard" | "pc" | "settings";

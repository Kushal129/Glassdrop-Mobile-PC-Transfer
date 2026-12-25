import type { AppSettings, ClipboardEntry, PCDevice, TransferItem } from "./types";

const KEYS = {
  settings: "glassdrop.settings.v1",
  lastPc: "glassdrop.last_pc.v1",
  paired: "glassdrop.paired.v1",
  transfers: "glassdrop.transfers.v1",
  clipboard: "glassdrop.clipboard.v1",
  knownPcs: "glassdrop.known_pcs.v1",
};

export const DEFAULT_SETTINGS: AppSettings = {
  autoSyncClipboard: true,
  revealOnDesktop: true,
  showPcToast: true,
  haptics: true,
  lastPcIp: "192.168.0.102",
  lastPcPort: 47474,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export const storage = {
  getSettings(): AppSettings {
    return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(KEYS.settings, {}) };
  },
  saveSettings(settings: AppSettings): void {
    writeJson(KEYS.settings, settings);
  },

  getLastPC(): PCDevice | null {
    return readJson<PCDevice | null>(KEYS.lastPc, null);
  },
  saveLastPC(device: PCDevice | null): void {
    writeJson(KEYS.lastPc, device);
  },

  isPaired(): boolean {
    return readJson<boolean>(KEYS.paired, false);
  },
  setPaired(val: boolean): void {
    writeJson(KEYS.paired, val);
  },

  getKnownPCs(): PCDevice[] {
    return readJson<PCDevice[]>(KEYS.knownPcs, []);
  },
  saveKnownPCs(devices: PCDevice[]): void {
    writeJson(KEYS.knownPcs, devices.slice(0, 12));
  },

  getTransfers(): TransferItem[] {
    return readJson<TransferItem[]>(KEYS.transfers, []);
  },
  saveTransfers(items: TransferItem[]): void {
    writeJson(KEYS.transfers, items.slice(0, 60));
  },

  getClipboardHistory(): ClipboardEntry[] {
    return readJson<ClipboardEntry[]>(KEYS.clipboard, []);
  },
  saveClipboardHistory(entries: ClipboardEntry[]): void {
    writeJson(KEYS.clipboard, entries.slice(0, 40));
  },
};

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 10) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

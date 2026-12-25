import type {
  DesktopFile,
  GlassDropNativePlugin,
  PCActionType,
  PCDevice,
  SharedPayload,
  TransferItem,
} from "./types";

export const DEFAULT_PORT = 47474;
const FALLBACK_DEFAULT_IP = "192.168.0.102";

function getNative(): GlassDropNativePlugin | undefined {
  return window.Capacitor?.Plugins?.GlassDropNative;
}

export function isNativeCapacitor(): boolean {
  return Boolean(window.Capacitor?.isNativePlatform?.() || getNative());
}

export function baseUrl(pc: Pick<PCDevice, "ip" | "port">): string {
  const cleanIp = pc.ip.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (cleanIp.includes(":")) {
    return `http://${cleanIp}`;
  }
  return `http://${cleanIp}:${pc.port || DEFAULT_PORT}`;
}

function wsUrl(pc: Pick<PCDevice, "ip" | "port">): string {
  const http = baseUrl(pc);
  return http.replace(/^http/i, "ws");
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 3500
): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

export interface WSEventHandlers {
  onOpen?: () => void;
  onClose?: () => void;
  onClipboard?: (text: string, timestamp?: number, source?: string) => void;
  onFileReceived?: (item: Partial<TransferItem>) => void;
  onHistory?: (items: TransferItem[]) => void;
}

class GlassDropBridge {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private activePc: PCDevice | null = null;
  private handlers: WSEventHandlers = {};
  private manuallyClosed = false;

  async haptic(style: "light" | "medium" | "heavy" | "success" | "warning" = "light"): Promise<void> {
    const native = getNative();
    if (native?.haptic) {
      try {
        await native.haptic({ style });
        return;
      } catch {
        // fallback below
      }
    }
    if ("vibrate" in navigator) {
      try {
        const ms = style === "success" ? 18 : style === "medium" ? 14 : style === "heavy" ? 26 : 9;
        navigator.vibrate(ms);
      } catch {
        // ignore
      }
    }
  }

  async ping(ip: string, port = DEFAULT_PORT): Promise<PCDevice | null> {
    const cleanIp = ip.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    if (!cleanIp) return null;
    const targetPort = cleanIp.includes(":")
      ? Number(cleanIp.split(":")[1]) || port
      : port;
    const hostOnly = cleanIp.includes(":") ? cleanIp.split(":")[0] : cleanIp;
    const start = performance.now();
    try {
      const res = await fetchWithTimeout(`${baseUrl({ ip: hostOnly, port: targetPort })}/api/ping`, {}, 2600);
      if (!res.ok) return null;
      const data = (await res.json()) as {
        id?: string;
        name?: string;
        hostname?: string;
        platform?: string;
        desktopPath?: string;
        desktop_path?: string;
        port?: number;
      };
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      return {
        id: data.id || `${hostOnly}:${data.port || targetPort}`,
        name: data.name || data.hostname || hostOnly,
        ip: hostOnly,
        port: data.port || targetPort,
        platform: data.platform || "Windows",
        desktopPath: data.desktopPath || data.desktop_path,
        online: true,
        latencyMs,
        lastSeen: Date.now(),
      };
    } catch {
      return null;
    }
  }

  async discoverPCs(savedIp?: string, savedPort = DEFAULT_PORT): Promise<PCDevice[]> {
    const found = new Map<string, PCDevice>();
    const native = getNative();

    // 1. Native UDP broadcast discovery on Android
    if (native?.discoverPCs) {
      try {
        const res = await native.discoverPCs({ timeoutMs: 2200 });
        for (const d of res.devices || []) {
          if (!d.ip) continue;
          const port = d.port || DEFAULT_PORT;
          const key = `${d.ip}:${port}`;
          found.set(key, {
            id: d.id || key,
            name: d.name || d.ip,
            ip: d.ip,
            port,
            platform: d.platform || "Windows",
            desktopPath: d.desktopPath,
            online: true,
            latencyMs: d.latencyMs,
            lastSeen: Date.now(),
          });
        }
      } catch {
        // continue with HTTP probes
      }
    }

    // 2. HTTP fallback probes for saved IP, default IP, and current host
    const candidates = new Set<string>();
    if (savedIp?.trim()) candidates.add(savedIp.trim());
    candidates.add(FALLBACK_DEFAULT_IP);
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host && host !== "localhost" && host !== "127.0.0.1") {
        candidates.add(host);
      }
    }

    const probeTasks = Array.from(candidates).map(async (ip) => {
      const port = ip === savedIp ? savedPort : DEFAULT_PORT;
      const pc = await this.ping(ip, port);
      if (pc) {
        found.set(`${pc.ip}:${pc.port}`, pc);
      }
    });

    await Promise.allSettled(probeTasks);
    return Array.from(found.values()).sort((a, b) => (a.latencyMs ?? 999) - (b.latencyMs ?? 999));
  }

  connectWebSocket(pc: PCDevice, handlers: WSEventHandlers): void {
    this.activePc = pc;
    this.handlers = handlers;
    this.manuallyClosed = false;
    this.clearReconnect();
    this.closeSocketOnly();

    try {
      const socket = new WebSocket(`${wsUrl(pc)}/ws`);
      this.ws = socket;

      socket.onopen = () => {
        this.handlers.onOpen?.();
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            text?: string;
            content?: string;
            source?: string;
            timestamp?: number;
            item?: Partial<TransferItem>;
            file?: Partial<TransferItem>;
            items?: TransferItem[];
            history?: TransferItem[];
          };
          if (msg.type === "clipboard") {
            const text = msg.text ?? msg.content ?? "";
            if (text) this.handlers.onClipboard?.(text, msg.timestamp, msg.source);
          } else if (msg.type === "file_received") {
            this.handlers.onFileReceived?.(msg.item ?? msg.file ?? {});
          } else if (msg.type === "history") {
            this.handlers.onHistory?.(msg.items ?? msg.history ?? []);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        this.handlers.onClose?.();
        if (!this.manuallyClosed && this.activePc) {
          this.reconnectTimer = window.setTimeout(() => {
            if (this.activePc && !this.manuallyClosed) {
              this.connectWebSocket(this.activePc, this.handlers);
            }
          }, 3500);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    } catch {
      this.handlers.onClose?.();
    }
  }

  disconnectWebSocket(): void {
    this.manuallyClosed = true;
    this.clearReconnect();
    this.closeSocketOnly();
  }

  private closeSocketOnly(): void {
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  async readClipboard(): Promise<string> {
    const native = getNative();
    if (native?.readClipboard) {
      try {
        const res = await native.readClipboard();
        return res.text ?? "";
      } catch {
        // fallback below
      }
    }
    try {
      return await navigator.clipboard.readText();
    } catch {
      return "";
    }
  }

  async writeClipboard(text: string): Promise<boolean> {
    const native = getNative();
    if (native?.writeClipboard) {
      try {
        await native.writeClipboard({ text });
        return true;
      } catch {
        // fallback below
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async getPendingShare(): Promise<SharedPayload | null> {
    const native = getNative();
    if (!native?.getPendingShare) return null;
    try {
      const res = await native.getPendingShare();
      return res.payload ?? null;
    } catch {
      return null;
    }
  }

  async clearPendingShare(): Promise<void> {
    const native = getNative();
    if (!native?.clearPendingShare) return;
    try {
      await native.clearPendingShare();
    } catch {
      // ignore
    }
  }

  async requestNotificationPermission(): Promise<boolean> {
    const native = getNative();
    if (!native?.requestNotificationPermission) return false;
    try {
      const res = await native.requestNotificationPermission();
      return Boolean(res?.granted);
    } catch {
      return false;
    }
  }

  async notifyTransfer(opts: {
    id: number;
    title: string;
    body: string;
    progress?: number;
    ongoing?: boolean;
    status?: "progress" | "success" | "error";
  }): Promise<void> {
    const native = getNative();
    if (!native?.showTransferNotification) return;
    try {
      await native.showTransferNotification(opts);
    } catch {
      // ignore on unsupported devices/web
    }
  }

  async getClipboard(pc: PCDevice): Promise<string> {
    const res = await fetchWithTimeout(`${baseUrl(pc)}/api/clipboard`, {}, 3500);
    if (!res.ok) throw new Error("Failed to read PC clipboard");
    const data = (await res.json()) as { text?: string; content?: string };
    return data.text ?? data.content ?? "";
  }

  async setClipboard(pc: PCDevice, text: string, showToast = true): Promise<boolean> {
    const res = await fetchWithTimeout(
      `${baseUrl(pc)}/api/clipboard`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, content: text, notify: showToast }),
      },
      4000
    );
    return res.ok;
  }

  async openUrl(pc: PCDevice, url: string): Promise<boolean> {
    const res = await fetchWithTimeout(
      `${baseUrl(pc)}/api/open-url`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      },
      4000
    );
    return res.ok;
  }

  async pcAction(pc: PCDevice, action: PCActionType): Promise<{ ok: boolean; message?: string }> {
    const actionMap: Record<PCActionType, string> = {
      screenshot: "screenshot",
      reveal_desktop: "reveal_desktop",
      media_play_pause: "play_pause",
      volume_mute: "mute",
      volume_down: "vol_down",
      volume_up: "vol_up",
      lock: "lock",
      shutdown: "shutdown",
    };
    const res = await fetchWithTimeout(
      `${baseUrl(pc)}/api/pc-action`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionMap[action] || action }),
      },
      12000
    );
    if (!res.ok) return { ok: false, message: "Action failed" };
    try {
      const data = (await res.json()) as { message?: string; filename?: string; ok?: boolean };
      return {
        ok: data.ok !== false,
        message: data.message || (data.filename ? `Saved ${data.filename}` : undefined),
      };
    } catch {
      return { ok: true };
    }
  }

  async setPcVolume(pc: PCDevice, value: number): Promise<boolean> {
    const level = Math.max(0, Math.min(100, Math.round(value)));
    const res = await fetchWithTimeout(
      `${baseUrl(pc)}/api/pc-action`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_volume", value: level }),
      },
      5000
    );
    return res.ok;
  }

  async uploadFile(
    pc: PCDevice,
    file: File,
    options: { revealOnDesktop?: boolean; showToast?: boolean } = {}
  ): Promise<{ ok: boolean; savedPath?: string; filename: string }> {
    const headers: Record<string, string> = {
      "X-Filename": encodeURIComponent(file.name),
      "X-Mime-Type": file.type || "application/octet-stream",
      "X-Reveal": String(Boolean(options.revealOnDesktop)),
      "Content-Type": file.type || "application/octet-stream",
    };

    const res = await fetchWithTimeout(
      `${baseUrl(pc)}/api/upload`,
      {
        method: "POST",
        headers,
        body: file,
      },
      120000
    );

    if (!res.ok) {
      throw new Error(`Upload failed (${res.status})`);
    }
    try {
      const data = (await res.json()) as {
        savedPath?: string;
        path?: string;
        filename?: string;
        name?: string;
      };
      return {
        ok: true,
        savedPath: data.savedPath || data.path,
        filename: data.filename || data.name || file.name,
      };
    } catch {
      return { ok: true, filename: file.name };
    }
  }

  async getHistory(pc: PCDevice): Promise<TransferItem[]> {
    const res = await fetchWithTimeout(`${baseUrl(pc)}/api/history`, {}, 4000);
    if (!res.ok) return [];
    type RawItem = Partial<TransferItem> & { type?: string; path?: string };
    const data = (await res.json()) as RawItem[] | { items?: RawItem[]; history?: RawItem[] };
    const raw = Array.isArray(data) ? data : data.items ?? data.history ?? [];
    return raw
      .filter((item) => (item.type === "file" || Boolean(item.filename)) && Boolean(item.filename))
      .map((item, idx) => ({
        id: item.id || `srv-${item.timestamp || 0}-${item.filename || idx}`,
        filename: item.filename || "file",
        size: Number(item.size) || 0,
        mimeType: item.mimeType,
        direction: item.direction || "phone_to_pc",
        status: item.status || "sent",
        timestamp: item.timestamp || Date.now(),
        pcName: item.pcName || pc.name,
        savedPath: item.savedPath || item.path,
      }));
  }

  async getDesktopFiles(pc: PCDevice): Promise<DesktopFile[]> {
    const res = await fetchWithTimeout(`${baseUrl(pc)}/api/desktop-files`, {}, 4500);
    if (!res.ok) return [];
    const data = (await res.json()) as
      | Array<DesktopFile & { mtime?: number }>
      | { files?: Array<DesktopFile & { mtime?: number }> };
    const list = Array.isArray(data) ? data : data.files ?? [];
    return list.map((f) => ({
      name: f.name,
      size: f.size,
      modified: f.modified ?? f.mtime ?? Date.now(),
      isDirectory: f.isDirectory,
      mimeType: f.mimeType,
    }));
  }

  getDownloadUrl(pc: PCDevice, filename: string): string {
    return `${baseUrl(pc)}/api/download?name=${encodeURIComponent(filename)}`;
  }

  async saveDownloadedFile(pc: PCDevice, filename: string): Promise<boolean> {
    const url = this.getDownloadUrl(pc, filename);
    const native = getNative();
    if (native?.saveDownloadedFile) {
      try {
        const res = await native.saveDownloadedFile({ url, filename });
        if (res.saved) return true;
      } catch {
        // fallback to anchor download
      }
    }
    try {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch {
      return false;
    }
  }
}

export const bridge = new GlassDropBridge();

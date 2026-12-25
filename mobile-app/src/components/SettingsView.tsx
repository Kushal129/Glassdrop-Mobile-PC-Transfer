import { ChevronDown, Laptop, LogOut, RefreshCw } from "lucide-react";
import { useState } from "react";

import { Switch } from "@/components/liquid-glass/controls/Switch";
import type { AppSettings, PCDevice } from "@/lib/types";

interface SettingsViewProps {
  settings: AppSettings;
  devices: PCDevice[];
  activePc: PCDevice | null;
  discovering: boolean;
  connectingManual: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectPc: (pc: PCDevice) => void;
  onDisconnect: () => void;
  onRescan: () => Promise<void>;
  onConnectManualIp: (ip: string, port: number) => Promise<boolean>;
}

export function SettingsView({
  settings,
  devices,
  activePc,
  discovering,
  connectingManual,
  onUpdateSettings,
  onSelectPc,
  onDisconnect,
  onRescan,
  onConnectManualIp,
}: SettingsViewProps) {
  const [ipExpanded, setIpExpanded] = useState(false);
  const [ipInput, setIpInput] = useState(settings.lastPcIp || "192.168.0.102");
  const [ipError, setIpError] = useState("");

  const handleManualConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setIpError("");
    const cleaned = ipInput.trim();
    if (!cleaned) {
      setIpError("Enter an IP address");
      return;
    }
    const ok = await onConnectManualIp(cleaned, settings.lastPcPort);
    if (!ok) {
      setIpError("PC didn't respond at that IP");
    } else {
      setIpExpanded(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Preferences with Liquid Glass Switches */}
      <section className="oled-panel rounded-[28px] p-4">
        <h2 className="mb-3 text-[16px] font-semibold tracking-tight text-white">Preferences</h2>

        <div className="divide-y divide-white/[0.07]">
          <div className="flex items-center justify-between gap-3 py-3 first:pt-1">
            <div>
              <p className="text-[14px] font-medium text-white/92">Auto-sync Clipboard</p>
              <p className="text-[12px] text-white/45">Keep phone and PC clipboard in sync</p>
            </div>
            <Switch
              checked={settings.autoSyncClipboard}
              onChange={(val) => onUpdateSettings({ autoSyncClipboard: val })}
              label=""
              color="#22c55e"
              size="md"
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-3">
            <div>
              <p className="text-[14px] font-medium text-white/92">Reveal on Desktop</p>
              <p className="text-[12px] text-white/45">Highlight received file in Explorer</p>
            </div>
            <Switch
              checked={settings.revealOnDesktop}
              onChange={(val) => onUpdateSettings({ revealOnDesktop: val })}
              label=""
              color="#22c55e"
              size="md"
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-3">
            <div>
              <p className="text-[14px] font-medium text-white/92">PC Toast Notifications</p>
              <p className="text-[12px] text-white/45">Show confirmation banner on Windows</p>
            </div>
            <Switch
              checked={settings.showPcToast}
              onChange={(val) => onUpdateSettings({ showPcToast: val })}
              label=""
              color="#818cf8"
              size="md"
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-3 last:pb-1">
            <div>
              <p className="text-[14px] font-medium text-white/92">Haptic Feedback</p>
              <p className="text-[12px] text-white/45">Subtle vibration on sends and actions</p>
            </div>
            <Switch
              checked={settings.haptics}
              onChange={(val) => onUpdateSettings({ haptics: val })}
              label=""
              color="#22c55e"
              size="md"
            />
          </div>
        </div>
      </section>

      {/* Discovered PCs */}
      <section className="oled-panel rounded-[28px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-[14px] font-semibold text-white/90">Discovered PCs</h3>
            <p className="text-[11px] text-white/42">Automatic local Wi-Fi discovery</p>
          </div>
          <button
            type="button"
            onClick={() => void onRescan()}
            disabled={discovering}
            className="oled-chip flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-white/85 transition active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${discovering ? "animate-spin" : ""}`} />
            <span>Rescan</span>
          </button>
        </div>

        {devices.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-white/35">
            {discovering ? "Scanning network…" : "No PCs discovered yet."}
          </p>
        ) : (
          <div className="space-y-2">
            {devices.map((pc) => {
              const selected = activePc?.id === pc.id;
              return (
                <button
                  key={pc.id}
                  type="button"
                  onClick={() => onSelectPc(pc)}
                  className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition ${
                    selected
                      ? "border-[#22c55e]/40 bg-[#22c55e]/10"
                      : "border-white/8 bg-white/[0.03] hover:bg-white/[0.06]"
                  }`}
                >
                  <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.06]">
                    <Laptop className="size-4 text-[#22c55e]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-white/92">{pc.name}</p>
                    <p className="text-[11px] text-white/45">
                      {pc.ip}:{pc.port}
                      {pc.latencyMs ? ` · ${pc.latencyMs} ms` : ""}
                    </p>
                  </div>
                  <span
                    className={`size-2 rounded-full ${
                      pc.online
                        ? "bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.75)]"
                        : "bg-white/25"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}

        {activePc && (
          <button
            type="button"
            onClick={onDisconnect}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/10 py-2.5 text-[13px] font-medium text-rose-300 transition active:scale-[0.98]"
          >
            <LogOut className="size-4" />
            <span>Disconnect {activePc.name}</span>
          </button>
        )}
      </section>

      {/* Quiet, understated, muted "Connect via IP" disclosure at the very bottom */}
      <div className="pt-2 pb-1 text-center">
        <button
          type="button"
          onClick={() => setIpExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-[12px] text-white/32 transition hover:text-white/55"
        >
          <span>Connect via IP</span>
          <ChevronDown
            className={`size-3 transition-transform duration-200 ${ipExpanded ? "rotate-180" : ""}`}
          />
        </button>

        {ipExpanded && (
          <form
            onSubmit={handleManualConnect}
            className="animate-fade-in-up mx-auto mt-2.5 flex max-w-xs items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5"
          >
            <input
              type="text"
              inputMode="decimal"
              value={ipInput}
              onChange={(e) => setIpInput(e.target.value)}
              placeholder="192.168.0.102"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-[12px] text-white/80 placeholder:text-white/25 focus:outline-none"
            />
            <button
              type="submit"
              disabled={connectingManual}
              className="shrink-0 rounded-xl border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[11px] font-medium text-white/75 transition hover:bg-white/[0.12] hover:text-white disabled:opacity-45"
            >
              {connectingManual ? "…" : "Connect"}
            </button>
          </form>
        )}
        {ipExpanded && ipError && (
          <p className="mt-1.5 text-[11px] text-rose-400/75">{ipError}</p>
        )}
      </div>
    </div>
  );
}

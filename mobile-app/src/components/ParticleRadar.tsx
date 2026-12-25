import { Laptop } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";

import type { PCDevice } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ParticleRadarProps {
  devices: PCDevice[];
  activePc: PCDevice | null;
  discovering: boolean;
  variant?: "compact" | "hero";
  onSelectPc: (pc: PCDevice) => void;
  onRescan: () => void;
}

interface Particle {
  ringAngle: number;
  ringJitter: number;
  diskAngle: number;
  diskRadius: number;
  size: number;
  baseAlpha: number;
  driftSpeed: number;
  twinkleFreq: number;
  twinklePhase: number;
  isEmerald: boolean;
  isRim: boolean;
}

const PARTICLE_COUNT = 220;
const SCAN_MIN_MS = 3000;

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createParticles(): Particle[] {
  const rand = seededRandom(20261225);
  const list: Particle[] = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const isRim = i < Math.floor(PARTICLE_COUNT * 0.28);
    list.push({
      ringAngle: (i / PARTICLE_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.14,
      ringJitter: (rand() - 0.5) * 14,
      diskAngle: rand() * Math.PI * 2,
      diskRadius: isRim ? 0.8 + rand() * 0.2 : Math.sqrt(rand()) * 0.88,
      size: isRim ? 1.1 + rand() * 1.4 : 0.9 + rand() * 1.5,
      baseAlpha: isRim ? 0.58 + rand() * 0.36 : 0.34 + rand() * 0.48,
      driftSpeed: (0.12 + rand() * 0.22) * (rand() < 0.5 ? 1 : -1),
      twinkleFreq: 1.2 + rand() * 2.2,
      twinklePhase: rand() * Math.PI * 2,
      isEmerald: rand() < 0.42,
      isRim,
    });
  }
  return list;
}

export const ParticleRadar: React.FC<ParticleRadarProps> = ({
  devices,
  discovering,
  variant = "hero",
  onSelectPc,
  onRescan,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[] | null>(null);
  if (!particlesRef.current) {
    particlesRef.current = createParticles();
  }

  // Exact 3-second border-ring scanning phase before revealing found PC
  const [scanDone, setScanDone] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setScanDone(true), SCAN_MIN_MS);
    return () => window.clearTimeout(id);
  }, []);

  const onlineDevices = useMemo(
    () => devices.filter((d) => d.online).slice(0, 4),
    [devices]
  );

  const showFound = scanDone && onlineDevices.length > 0;
  const isScanning = !scanDone || (discovering && onlineDevices.length === 0);

  // Smooth morph blend: 0 = border ring, 1 = full filled orb
  const stateRef = useRef({ fillTarget: 0, fill: 0, scanning: true });
  useEffect(() => {
    stateRef.current.fillTarget = showFound ? 1 : 0;
    stateRef.current.scanning = isScanning;
  }, [showFound, isScanning]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particles = particlesRef.current!;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    let width = 320;
    let height = 320;
    let dpr = 1;
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(180, Math.round(rect.width));
      height = Math.max(180, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const s = stateRef.current;
      const lerpRate = 1 - Math.exp(-dt * 3.8);
      s.fill += (s.fillTarget - s.fill) * lerpRate;

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const radius = Math.min(width, height) * 0.4;

      // Sonar pulse rings while scanning (border-only phase)
      if (s.fill < 0.35 && s.scanning && !reduced) {
        const pulseFade = 1 - s.fill / 0.35;
        for (let p = 0; p < 2; p++) {
          const prog = (elapsed * 0.55 + p * 0.5) % 1;
          const pr = radius * (0.98 + prog * 0.24);
          const alpha = (1 - prog) * 0.32 * pulseFade;
          ctx.beginPath();
          ctx.arc(cx, cy, pr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(34, 197, 94, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }
      }

      // Draw particles: morph smoothly from outer border ring (fill=0) -> full disk (fill=1)
      const f = s.fill;
      const breath = 1 + Math.sin(elapsed * 1.4) * 0.015;

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const angleSpin = elapsed * pt.driftSpeed * (reduced ? 0 : 1);

        // Border ring position
        const rAngle = pt.ringAngle + angleSpin * 0.9;
        const rDist = radius + pt.ringJitter;
        const rx = cx + Math.cos(rAngle) * rDist;
        const ry = cy + Math.sin(rAngle) * rDist;

        // Full filled orb position
        const dAngle = pt.diskAngle + angleSpin * 0.45;
        const dDist = pt.diskRadius * radius * breath;
        const dx = cx + Math.cos(dAngle) * dDist;
        const dy = cy + Math.sin(dAngle) * dDist;

        const x = rx + (dx - rx) * f;
        const y = ry + (dy - ry) * f;

        const twinkle = reduced
          ? 1
          : 0.7 + 0.3 * Math.sin(elapsed * pt.twinkleFreq + pt.twinklePhase);
        const alpha = Math.min(1, pt.baseAlpha * twinkle);

        const color = pt.isEmerald
          ? `rgba(34, 197, 94, ${alpha.toFixed(3)})`
          : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    rafId = window.requestAnimationFrame(drawFrame);

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (rafId === null && !reduced) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const primaryPc = onlineDevices[0] ?? null;

  return (
    <div className="flex w-full flex-col items-center">
      {/* Pure borderless OLED #000000 particle orb stage */}
      <div
        ref={containerRef}
        onClick={() => {
          if (showFound && primaryPc) {
            onSelectPc(primaryPc);
          } else if (!isScanning) {
            setScanDone(false);
            window.setTimeout(() => setScanDone(true), SCAN_MIN_MS);
            onRescan();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={
          showFound && primaryPc
            ? `Tap to connect to ${primaryPc.name}`
            : isScanning
              ? "Finding PC"
              : "No PC found. Tap to scan"
        }
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (showFound && primaryPc) onSelectPc(primaryPc);
            else if (!isScanning) onRescan();
          }
        }}
        className={cn(
          "relative w-full cursor-pointer select-none overflow-hidden bg-black",
          variant === "hero" ? "h-[330px]" : "h-[228px]"
        )}
      >
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 block h-full w-full"
          aria-hidden="true"
        />

        {/* Once filled (after 3s), show PC icon + name cleanly INSIDE the glowing orb */}
        {showFound && primaryPc && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center animate-fade-in-up">
            <div className="mb-2 grid size-12 place-items-center rounded-full bg-black/70">
              <Laptop className="size-6 text-[#22c55e]" />
            </div>
            <span className="max-w-[180px] truncate rounded-full bg-black/65 px-3.5 py-1 text-[17px] font-semibold tracking-tight text-white">
              {primaryPc.name}
            </span>
          </div>
        )}
      </div>

      {/* Dynamic status text BELOW the orb */}
      <div className="mt-2 flex min-h-[36px] flex-col items-center justify-center gap-2">
        {isScanning ? (
          <span className="text-[13.5px] font-medium text-white/55">
            Finding PC…
          </span>
        ) : showFound ? (
          <>
            <span className="inline-flex items-center gap-2 text-[13.5px] font-medium text-white/85">
              <span className="size-2 rounded-full bg-[#22c55e]" />
              Tap to connect
            </span>
            {onlineDevices.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {onlineDevices.slice(1).map((pc) => (
                  <button
                    key={pc.id}
                    type="button"
                    onClick={() => onSelectPc(pc)}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-white/65 transition active:text-white"
                  >
                    <span className="size-1.5 rounded-full bg-[#22c55e]" />
                    {pc.name}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              setScanDone(false);
              window.setTimeout(() => setScanDone(true), SCAN_MIN_MS);
              onRescan();
            }}
            className="text-[13.5px] font-medium text-white/55 transition active:text-white"
          >
            No PC found · Tap to scan
          </button>
        )}
      </div>
    </div>
  );
};

export default ParticleRadar;

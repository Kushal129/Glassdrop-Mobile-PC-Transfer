/**
 * Ultra-smooth, instant 60 FPS GPU-composited emerald + white wave transition.
 * Starts at frame 0 (no WebGL init lag on Android Mali GPUs).
 */
export function playConnectSweep(onReveal: () => void): void {
  if (typeof document === "undefined") {
    onReveal();
    return;
  }

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (reduced) {
    onReveal();
    return;
  }

  const overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.cssText = [
    "position:fixed",
    "inset:0",
    "z-index:9999",
    "pointer-events:none",
    "overflow:hidden",
  ].join(";");

  const ring = document.createElement("div");
  ring.style.cssText = [
    "position:absolute",
    "left:50%",
    "top:50%",
    "width:150vmax",
    "height:150vmax",
    "border-radius:9999px",
    "background:radial-gradient(circle, rgba(34,197,94,0.22) 0%, rgba(34,197,94,0.34) 36%, rgba(255,255,255,0.62) 48%, rgba(34,197,94,0.18) 58%, transparent 70%)",
    "transform:translate(-50%,-50%) scale(0.06)",
    "opacity:0.95",
    "will-change:transform,opacity",
  ].join(";");

  overlay.appendChild(ring);
  document.body.appendChild(overlay);

  // Switch screens right as the bright wave crests across the viewport
  window.setTimeout(() => {
    onReveal();
  }, 170);

  const anim = ring.animate(
    [
      { transform: "translate(-50%,-50%) scale(0.06)", opacity: 0.9 },
      { transform: "translate(-50%,-50%) scale(0.55)", opacity: 1, offset: 0.42 },
      { transform: "translate(-50%,-50%) scale(1.12)", opacity: 0 },
    ],
    { duration: 540, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
  );

  void anim.finished
    .catch(() => {})
    .then(() => {
      overlay.remove();
    });
}

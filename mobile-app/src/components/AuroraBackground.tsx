/**
 * Pure solid OLED Black (#000000) backdrop - zero gradients, zero extra glow.
 */
export function AuroraBackground() {
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-black" />;
}

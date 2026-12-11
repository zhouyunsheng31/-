import type { CSSProperties, ReactNode } from "react";

/** M3 Expressive 风格的"曲奇/花形"形状 */
export function cookiePath(n = 8, a = 0.07, R = 46, steps = 160) {
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = R * (1 + a * Math.cos(n * t));
    const x = (50 + r * Math.cos(t)).toFixed(2);
    const y = (50 + r * Math.sin(t)).toFixed(2);
    d += `${i === 0 ? "M" : "L"}${x} ${y}`;
  }
  return d + "Z";
}

export function Cookie({
  n = 8,
  a = 0.07,
  className = "",
  style,
  children,
  spin = false,
}: {
  n?: number;
  a?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  spin?: boolean;
}) {
  return (
    <div className={`relative grid place-items-center ${className}`} style={style}>
      <svg
        viewBox="0 0 100 100"
        className={`absolute inset-0 h-full w-full ${spin ? "anim-spin-slow" : ""}`}
        fill="currentColor"
        aria-hidden
      >
        <path d={cookiePath(n, a)} />
      </svg>
      <div className="relative grid place-items-center">{children}</div>
    </div>
  );
}

const WAVE = (() => {
  let d = "M0 8";
  for (let i = 0; i < 40; i++) d += ` q10 -8 20 0 t20 0`;
  return d;
})();

/** 波浪形进度条（Expressive wavy progress） */
export function WavyProgress({
  value,
  className = "",
  indeterminate = false,
}: {
  value: number; // 0..1
  className?: string;
  indeterminate?: boolean;
}) {
  const pct = indeterminate ? 100 : Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={`relative h-4 w-full text-primary ${className}`}>
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-current opacity-20" />
      <div
        className="absolute inset-y-0 left-0 overflow-hidden"
        style={{ width: `${pct}%`, transition: "width 0.8s var(--spring-soft)" }}
      >
        <svg
          width="1600"
          height="16"
          viewBox="0 0 1600 16"
          fill="none"
          style={{ animation: "wave 0.9s linear infinite" }}
        >
          <path d={WAVE} stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

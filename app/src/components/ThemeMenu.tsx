"use client";

import { Check, Monitor, Moon, Sun, X } from "lucide-react";
import { THEMES } from "@/lib/theme-list";

export type Mode = "auto" | "light" | "dark";

export function ThemeMenu({
  theme,
  mode,
  onTheme,
  onMode,
  onClose,
}: {
  theme: string;
  mode: Mode;
  onTheme: (id: string) => void;
  onMode: (m: Mode) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="anim-fade fixed inset-0 z-50 grid place-items-end bg-black/40 sm:place-items-center"
      onClick={onClose}
    >
      <div
        className="anim-sheet relative w-full max-w-md rounded-t-[44px] p-6 sm:rounded-[44px] sm:p-8"
        style={{ background: "var(--md-surface-container-low)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="icon-btn absolute right-3 top-3" onClick={onClose} aria-label="关闭">
          <X />
        </button>
        <h2 className="text-2xl font-black tracking-tight">个性化配色</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          基于 Material 3 动态色彩，一键生成整套明暗配色。
        </p>

        <div className="mt-5 grid grid-cols-4 gap-3">
          {THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                onClick={() => onTheme(t.id)}
                className="flex flex-col items-center gap-1.5"
              >
                <span
                  className="relative grid h-16 w-16 place-items-center text-2xl text-white"
                  style={{
                    background: `conic-gradient(from 200deg, ${t.seed}, color-mix(in srgb, ${t.seed} 55%, white), color-mix(in srgb, ${t.seed} 70%, black), ${t.seed})`,
                    borderRadius: active ? "50%" : "24px",
                    transform: active ? "scale(1.1)" : "scale(1)",
                    boxShadow: active ? `0 0 0 4px var(--md-surface), 0 0 0 7px ${t.seed}` : "none",
                    transition:
                      "border-radius .5s var(--spring), transform .5s var(--spring), box-shadow .3s",
                  }}
                >
                  {active ? <Check size={26} strokeWidth={3} /> : t.emoji}
                </span>
                <span className={`text-xs font-bold ${active ? "text-primary" : "text-on-surface-variant"}`}>
                  {t.name}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex rounded-full bg-surface-highest p-1">
          {(
            [
              ["auto", "跟随系统", Monitor],
              ["light", "浅色", Sun],
              ["dark", "深色", Moon],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => onMode(id)}
              className={`flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-bold transition-all duration-500 ${mode === id ? "bg-primary text-on-primary" : "text-on-surface-variant"}`}
              style={{ transitionTimingFunction: "var(--spring)" }}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

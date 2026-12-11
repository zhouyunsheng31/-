"use client";

import { useState } from "react";
import { Lock, ShieldCheck, User as UserIcon, X } from "lucide-react";
import { Cookie } from "./shapes";
import { api, type User } from "@/lib/client";

export function AuthDialog({
  initialMode = "register",
  hasData,
  onClose,
  onAuthed,
}: {
  initialMode?: "login" | "register";
  hasData: boolean;
  onClose: () => void;
  onAuthed: (u: User) => void;
}) {
  const [mode, setMode] = useState(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ user: User }>(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      onAuthed(r.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="anim-fade fixed inset-0 z-50 grid place-items-end bg-black/40 sm:place-items-center"
      onClick={onClose}
    >
      <div
        className="anim-sheet relative w-full max-w-md overflow-hidden rounded-t-[44px] bg-surface-container-high p-6 sm:rounded-[44px] sm:p-8"
        style={{ background: "var(--md-surface-container-low)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <Cookie
          n={9}
          a={0.08}
          spin
          className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 text-primary-container"
        />
        <button className="icon-btn absolute right-3 top-3" onClick={onClose} aria-label="关闭">
          <X />
        </button>

        <div className="relative">
          <Cookie n={8} className="h-16 w-16 text-primary">
            <ShieldCheck className="text-on-primary" size={30} />
          </Cookie>
          <h2 className="mt-4 text-3xl font-black tracking-tight">
            {mode === "register" ? "注册保存数据" : "欢迎回来"}
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            {mode === "register"
              ? hasData
                ? "你刚才拍的题会原样保留在新账号里。"
                : "注册后，题目和复习计划可以在任何设备上找回。"
              : hasData
                ? "登录后，这台设备上的访客题目会并入你的账号。"
                : "登录以同步你的复习计划。"}
          </p>

          <div className="mt-5 flex rounded-full bg-surface-highest p-1">
            {(["register", "login"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError("");
                }}
                className={`h-10 flex-1 rounded-full text-sm font-bold transition-all duration-500 ${mode === m ? "bg-primary text-on-primary" : "text-on-surface-variant"}`}
                style={{ transitionTimingFunction: "var(--spring)" }}
              >
                {m === "register" ? "注册" : "登录"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <label className="flex items-center gap-3 rounded-2xl bg-surface-highest px-4 focus-within:ring-2 focus-within:ring-primary">
              <UserIcon size={20} className="text-on-surface-variant" />
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="用户名"
                autoComplete="username"
                className="h-14 w-full bg-transparent outline-none placeholder:text-on-surface-variant/70"
                required
              />
            </label>
            <label className="flex items-center gap-3 rounded-2xl bg-surface-highest px-4 focus-within:ring-2 focus-within:ring-primary">
              <Lock size={20} className="text-on-surface-variant" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="密码（至少 6 位）"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className="h-14 w-full bg-transparent outline-none placeholder:text-on-surface-variant/70"
                required
              />
            </label>
            {error && (
              <p className="rounded-2xl bg-error-container px-4 py-2 text-sm font-medium text-on-error-container">
                {error}
              </p>
            )}
            <button className="btn btn-filled btn-lg w-full" disabled={busy}>
              {busy ? "请稍候…" : mode === "register" ? "创建账号" : "登录"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LogIn, LogOut, Palette, Swords, X } from "lucide-react";
import { ReviewCard } from "./ReviewCard";
import { UploadCard } from "./UploadCard";
import { CalendarCard } from "./CalendarCard";
import { ReviewSession } from "./ReviewSession";
import { AuthDialog } from "./AuthDialog";
import { ThemeMenu, type Mode } from "./ThemeMenu";
import { Cookie } from "./shapes";
import { api, todayStr, type HomeData, type User } from "@/lib/client";

function applyTheme(theme: string, mode: Mode) {
  const d = document.documentElement;
  const dark =
    mode === "dark" ||
    (mode === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  d.setAttribute("data-theme", theme);
  if (dark) d.setAttribute("data-mode", "dark");
  else d.removeAttribute("data-mode");
  const meta = document.querySelector('meta[name="theme-color"]');
  const surface = getComputedStyle(d).getPropertyValue("--md-surface").trim();
  if (meta && surface) meta.setAttribute("content", surface);
}

export function Home() {
  const [today, setToday] = useState("");
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [calKey, setCalKey] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register" | null>(null);
  const [themeOpen, setThemeOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [theme, setTheme] = useState("violet");
  const [mode, setMode] = useState<Mode>("auto");
  const [guideHidden, setGuideHidden] = useState(false);
  const todayRef = useRef("");

  const refresh = useCallback(async () => {
    const t = todayRef.current;
    if (!t) return;
    try {
      const d = await api<HomeData>(`/api/home?today=${t}`);
      setData(d);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
      setCalKey((k) => k + 1);
    }
  }, []);

  // 初始化：今天日期、主题偏好、引导箭头状态
  useEffect(() => {
    const t = todayStr();
    todayRef.current = t;
    setToday(t);
    setTheme(localStorage.getItem("bbz-theme") || "violet");
    setMode((localStorage.getItem("bbz-mode") as Mode) || "auto");
    setGuideHidden(sessionStorage.getItem("bbz-guide-hidden") === "1");
    void refresh();

    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      const nt = todayStr();
      if (nt !== todayRef.current) {
        todayRef.current = nt;
        setToday(nt);
      }
      void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [refresh]);

  // 跟随系统深浅色
  useEffect(() => {
    if (mode !== "auto") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => applyTheme(theme, "auto");
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [mode, theme]);

  function chooseTheme(id: string) {
    setTheme(id);
    localStorage.setItem("bbz-theme", id);
    applyTheme(id, mode);
  }
  function chooseMode(m: Mode) {
    setMode(m);
    localStorage.setItem("bbz-mode", m);
    applyTheme(theme, m);
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    setUserMenu(false);
    setData(null);
    setLoading(true);
    await refresh();
  }

  const user: User | null = data?.user ?? null;
  const loggedIn = !!user && !user.isGuest;
  const hasData = (data?.totalQuestions ?? 0) > 0;
  const showGuide = !loggedIn && !guideHidden && !loading;

  return (
    <div className="min-h-dvh pb-16">
      {/* ---------- Top app bar ---------- */}
      <header className="sticky top-0 z-30 bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
          <Cookie n={8} a={0.09} className="h-11 w-11 text-primary">
            <Swords size={22} className="text-on-primary" />
          </Cookie>
          <div className="mr-auto leading-none">
            <h1 className="text-2xl font-black tracking-tight">百题斩</h1>
            <p className="mt-0.5 text-[11px] font-semibold text-on-surface-variant">
              一天一题，遗忘必斩
            </p>
          </div>

          <button className="icon-btn" onClick={() => setThemeOpen(true)} aria-label="切换主题配色">
            <Palette />
          </button>

          <div className="relative">
            {loggedIn ? (
              <>
                <button
                  onClick={() => setUserMenu((v) => !v)}
                  className="grid h-11 w-11 place-items-center bg-primary text-lg font-black text-on-primary transition-[border-radius] duration-500"
                  style={{
                    borderRadius: userMenu ? "14px" : "50%",
                    transitionTimingFunction: "var(--spring)",
                  }}
                  aria-label="账号"
                >
                  {user?.username?.slice(0, 1).toUpperCase()}
                </button>
                {userMenu && (
                  <div className="anim-pop absolute right-0 top-14 z-40 w-52 rounded-3xl bg-surface-container-high p-2 shadow-xl" style={{ background: "var(--md-surface-container-high)" }}>
                    <div className="px-4 py-2 text-sm">
                      <div className="font-extrabold">{user?.username}</div>
                      <div className="text-xs text-on-surface-variant">数据已保存到账号</div>
                    </div>
                    <button className="btn btn-text w-full justify-start" onClick={logout}>
                      <LogOut size={18} /> 退出登录
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button className="btn btn-filled" onClick={() => setAuthMode("register")}>
                <LogIn size={18} />
                登录 / 注册
              </button>
            )}

            {showGuide && (
              <div
                className="pointer-events-none absolute right-3 top-full z-40 mt-1 w-[15.5rem] sm:right-6"
                aria-live="polite"
              >
                <svg
                  viewBox="0 0 80 70"
                  className="ml-auto mr-1 h-16 w-20 text-primary"
                  style={{ animation: "arrow-bob 1.4s ease-in-out infinite" }}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 66 C 14 38, 40 40, 58 12" />
                  <path d="M40 10 L 60 8 L 62 28" />
                </svg>
                <div className="pointer-events-auto relative -mt-1 rounded-[28px] rounded-tr-lg bg-inverse-surface p-4 pr-9 text-inverse-on-surface shadow-xl anim-pop">
                  <p className="text-sm font-bold leading-snug">
                    {hasData
                      ? `已有 ${data?.totalQuestions} 道题暂存在访客身份下，注册账号才能永久保存！`
                      : "先用起来吧！注册 / 登录账号，可以保存你的学习数据。"}
                  </p>
                  <button
                    className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full opacity-70 hover:opacity-100"
                    onClick={() => {
                      setGuideHidden(true);
                      sessionStorage.setItem("bbz-guide-hidden", "1");
                    }}
                    aria-label="关闭提示"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ---------- Content ---------- */}
      <main className="mx-auto mt-2 max-w-2xl px-4">
        {data && data.streak > 0 && (
          <div className="mb-3 flex items-center gap-2 px-2 text-sm font-bold text-on-surface-variant">
            <span className="text-lg">🔥</span> 已连续学习 {data.streak} 天
            <span className="opacity-60">· 共收录 {data.totalQuestions} 题</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <ReviewCard
            data={data}
            today={today}
            loading={loading || !today}
            onStart={() => setReviewing(true)}
          />
          {today && <UploadCard today={today} onSaved={refresh} />}
        </div>

        <div className="mt-6">
          {today && <CalendarCard today={today} refreshKey={calKey} onChanged={refresh} />}
        </div>

        <footer className="mt-10 text-center text-xs text-on-surface-variant">
          艾宾浩斯复习节点：学习后第 1 · 2 · 4 · 7 · 15 · 30 天
        </footer>
      </main>

      {reviewing && data && (
        <ReviewSession
          items={data.due}
          today={today}
          onClose={() => {
            setReviewing(false);
            void refresh();
          }}
        />
      )}
      {authMode && (
        <AuthDialog
          initialMode={authMode}
          hasData={hasData}
          onClose={() => setAuthMode(null)}
          onAuthed={() => {
            setAuthMode(null);
            setLoading(true);
            void refresh();
          }}
        />
      )}
      {themeOpen && (
        <ThemeMenu
          theme={theme}
          mode={mode}
          onTheme={chooseTheme}
          onMode={chooseMode}
          onClose={() => setThemeOpen(false)}
        />
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Check, ChevronDown, Frown, Meh, PartyPopper, Smile, X } from "lucide-react";
import { Cookie, WavyProgress } from "./shapes";
import { MathText } from "./MathText";
import { QuestionImage } from "./QuestionImage";
import {
  ROUND_LABEL,
  api,
  daysBetween,
  typeTone,
  type ReviewItem,
} from "@/lib/client";

const GRADES = [
  { id: "forgot", label: "忘了", hint: "明天起重新开始", icon: Frown, cls: "btn-error" },
  { id: "hard", label: "模糊", hint: "后续计划顺延 1 天", icon: Meh, cls: "btn-tonal" },
  { id: "good", label: "记得", hint: "按计划继续", icon: Smile, cls: "btn-filled" },
] as const;

export function ReviewSession({
  items,
  today,
  onClose,
}: {
  items: ReviewItem[];
  today: string;
  onClose: () => void;
}) {
  const [queue] = useState(items);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showText, setShowText] = useState(false);
  const [stats, setStats] = useState({ good: 0, hard: 0, forgot: 0 });
  const finished = i >= queue.length;
  const cur = queue[i];

  async function grade(g: "good" | "hard" | "forgot") {
    if (!cur || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/reviews/${cur.reviewId}`, {
        method: "POST",
        body: JSON.stringify({ grade: g, today }),
      });
      setStats((s) => ({ ...s, [g]: s[g] + 1 }));
      setShowText(false);
      setI((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "提交失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface anim-sheet">
      <header className="flex items-center gap-3 px-4 py-3">
        <button className="icon-btn" onClick={onClose} aria-label="关闭">
          <X />
        </button>
        <div className="flex-1">
          <WavyProgress value={finished ? 1 : i / queue.length} />
        </div>
        <span className="w-14 text-right text-sm font-bold text-on-surface-variant">
          {Math.min(i + 1, queue.length)}/{queue.length}
        </span>
      </header>

      {finished ? (
        <div className="grid flex-1 place-items-center px-6 text-center">
          <div className="anim-pop max-w-sm">
            <Cookie n={9} spin className="mx-auto h-40 w-40 text-tertiary-container">
              <PartyPopper size={64} className="text-on-tertiary-container" />
            </Cookie>
            <h2 className="mt-6 text-4xl font-black tracking-tight">复习完成！</h2>
            <p className="mt-2 text-on-surface-variant">
              共 {queue.length} 道：记得 {stats.good} · 模糊 {stats.hard} · 忘了 {stats.forgot}
            </p>
            <button onClick={onClose} className="btn btn-filled btn-lg mt-8 w-full">
              <Check /> 返回首页
            </button>
          </div>
        </div>
      ) : (
        <>
          <main key={cur.reviewId} className="anim-pop mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`chip ${typeTone(cur.qtype)}`}>{cur.qtype}</span>
              <span className="chip bg-surface-highest">{cur.subject}</span>
              <span className="chip bg-secondary-container text-on-secondary-container">
                {ROUND_LABEL[cur.round]}复习
              </span>
              {daysBetween(today, cur.scheduledDate) > 0 && (
                <span className="chip bg-error-container text-on-error-container">
                  逾期 {daysBetween(today, cur.scheduledDate)} 天
                </span>
              )}
            </div>

            <div className="mt-4 overflow-hidden rounded-[32px] border-2 border-outline-variant bg-white">
              {cur.photoId ? (
                <QuestionImage
                  photoId={cur.photoId}
                  bbox={cur.bbox}
                  photoW={cur.photoW}
                  photoH={cur.photoH}
                />
              ) : (
                <MathText text={cur.content} className="block p-5 text-slate-900" />
              )}
            </div>

            {cur.content && (
              <div className="mt-3 rounded-3xl bg-surface-container">
                <button
                  className="flex w-full items-center justify-between px-5 py-3 text-sm font-semibold"
                  onClick={() => setShowText((v) => !v)}
                >
                  识别文本
                  <ChevronDown
                    className="transition-transform"
                    style={{ transform: showText ? "rotate(180deg)" : "none" }}
                  />
                </button>
                {showText && (
                  <MathText
                    text={cur.content}
                    className="block px-5 pb-4 text-sm leading-relaxed text-on-surface-variant"
                  />
                )}
              </div>
            )}
            <p className="mt-4 px-2 text-center text-sm text-on-surface-variant">
              先自己想一遍思路/答案，再诚实地选择掌握程度
            </p>
          </main>

          <footer className="mx-auto w-full max-w-2xl px-4 pb-6">
            {error && <p className="mb-2 text-center text-sm text-error">{error}</p>}
            <div className="grid grid-cols-3 gap-2">
              {GRADES.map((g) => (
                <button
                  key={g.id}
                  disabled={busy}
                  onClick={() => grade(g.id)}
                  className={`btn ${g.cls} h-auto flex-col gap-1 py-3`}
                  style={{ borderRadius: "28px" }}
                >
                  <g.icon size={26} />
                  <span className="text-base">{g.label}</span>
                  <span className="text-[10px] font-medium opacity-75">{g.hint}</span>
                </button>
              ))}
            </div>
          </footer>
        </>
      )}
    </div>
  );
}

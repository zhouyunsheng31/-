"use client";

import { BookOpenCheck, PartyPopper, Play, Sparkles } from "lucide-react";
import { Cookie, WavyProgress } from "./shapes";
import {
  ROUND_LABEL,
  daysBetween,
  prettyDate,
  typeTone,
  type HomeData,
} from "@/lib/client";

export function ReviewCard({
  data,
  today,
  loading,
  onStart,
}: {
  data: HomeData | null;
  today: string;
  loading: boolean;
  onStart: () => void;
}) {
  const due = data?.due ?? [];
  const done = data?.doneToday ?? 0;
  const total = due.length + done;
  const byType = new Map<string, number>();
  const bySubject = new Map<string, number>();
  for (const d of due) {
    byType.set(d.qtype, (byType.get(d.qtype) ?? 0) + 1);
    bySubject.set(d.subject, (bySubject.get(d.subject) ?? 0) + 1);
  }

  return (
    <section
      className="relative overflow-hidden bg-primary-container text-on-primary-container"
      style={{ borderRadius: "44px 44px 20px 20px" }}
    >
      <Cookie
        n={10}
        a={0.08}
        spin
        className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 text-primary opacity-15"
      />
      <Cookie
        n={6}
        a={0.1}
        className="pointer-events-none absolute -bottom-10 -left-8 h-36 w-36 text-tertiary opacity-15"
      />

      <div className="relative p-6 sm:p-8">
        <div className="flex items-center gap-2 text-sm font-semibold opacity-80">
          <BookOpenCheck size={18} />
          今日复习 · {prettyDate(today)}
        </div>

        {loading ? (
          <div className="mt-5 space-y-3">
            <div className="skeleton h-16 w-40 rounded-3xl" />
            <div className="skeleton h-8 w-64 rounded-2xl" />
            <div className="skeleton h-20 w-full rounded-3xl" />
          </div>
        ) : due.length === 0 ? (
          <div className="mt-4 flex items-center gap-4">
            <Cookie n={8} className="h-20 w-20 shrink-0 text-primary">
              {total > 0 ? (
                <PartyPopper className="text-on-primary" size={34} />
              ) : (
                <Sparkles className="text-on-primary" size={34} />
              )}
            </Cookie>
            <div>
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight">
                {total > 0 ? "今日复习已清空！" : "今天没有待复习"}
              </h2>
              <p className="mt-1 text-sm opacity-80">
                {total > 0
                  ? `已完成 ${done} 道，漂亮！明天继续保持。`
                  : data?.totalQuestions
                    ? `接下来还有 ${data.upcoming} 次复习排在后面的日子。`
                    : "拍下你今天做的题，系统会自动安排复习。"}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-3 flex items-end gap-3">
              <span className="text-7xl font-black leading-none tracking-tighter sm:text-8xl">
                {due.length}
              </span>
              <span className="pb-2 text-xl font-bold">道题待复习</span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {[...byType.entries()].map(([t, n]) => (
                <span key={t} className="chip bg-primary text-on-primary">
                  {t} × {n}
                </span>
              ))}
              {[...bySubject.entries()].map(([t, n]) => (
                <span key={t} className="chip text-on-primary-container">
                  {t} {n}
                </span>
              ))}
            </div>

            <ul className="mt-5 space-y-2">
              {due.slice(0, 3).map((d) => {
                const late = daysBetween(today, d.scheduledDate);
                return (
                  <li
                    key={d.reviewId}
                    className="flex items-center gap-3 rounded-3xl bg-surface-lowest/70 p-3 pr-4 text-on-surface backdrop-blur"
                  >
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xs font-bold ${typeTone(d.qtype)}`}
                    >
                      {d.qtype.slice(0, 2)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {d.title || "（图片题目）"}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {d.subject} · {ROUND_LABEL[d.round]}复习
                        {late > 0 ? ` · 逾期 ${late} 天` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
              {due.length > 3 && (
                <li className="px-2 text-xs font-medium opacity-70">
                  还有 {due.length - 3} 道题…
                </li>
              )}
            </ul>

            {done > 0 && (
              <div className="mt-5">
                <div className="mb-1 flex justify-between text-xs font-semibold opacity-80">
                  <span>今日进度</span>
                  <span>
                    {done}/{total}
                  </span>
                </div>
                <WavyProgress value={done / total} />
              </div>
            )}

            <button onClick={onStart} className="btn btn-filled btn-lg mt-6 w-full sm:w-auto">
              <Play size={20} fill="currentColor" />
              开始复习
            </button>
          </>
        )}
      </div>
    </section>
  );
}

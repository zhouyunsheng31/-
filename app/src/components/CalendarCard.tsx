"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid3x3,
  Plus,
  Trash2,
} from "lucide-react";
import {
  ROUND_LABEL,
  api,
  fmtDate,
  heatLevel,
  parseDate,
  prettyDate,
  shiftDate,
  typeTone,
  type DayDetail,
} from "@/lib/client";

type DayStat = { studied: number; done: number; pending: number };

function useRange(from: string, to: string, refreshKey: number) {
  const [days, setDays] = useState<Record<string, DayStat>>({});
  useEffect(() => {
    let alive = true;
    api<{ days: Record<string, DayStat> }>(`/api/calendar?from=${from}&to=${to}`)
      .then((r) => alive && setDays(r.days))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [from, to, refreshKey]);
  return days;
}

const WEEK = ["一", "二", "三", "四", "五", "六", "日"];

export function CalendarCard({
  today,
  refreshKey,
  onChanged,
}: {
  today: string;
  refreshKey: number;
  onChanged: () => void;
}) {
  const [view, setView] = useState<"month" | "wall">("month");
  const [cursor, setCursor] = useState(() => today.slice(0, 7)); // YYYY-MM
  const [selected, setSelected] = useState(today);

  // 月历范围（6 行 × 7 列，周一开头）
  const first = parseDate(`${cursor}-01`);
  const gridStart = shiftDate(fmtDate(first), -((first.getDay() + 6) % 7));
  const gridEnd = shiftDate(gridStart, 41);
  // 热力墙范围：过去 26 周 + 未来 4 周
  const todayDate = parseDate(today);
  const wallStart = shiftDate(today, -((todayDate.getDay() + 6) % 7) - 25 * 7);
  const wallEnd = shiftDate(wallStart, 30 * 7 - 1);

  const from = view === "month" ? gridStart : wallStart;
  const to = view === "month" ? gridEnd : wallEnd;
  const stats = useRange(from, to, refreshKey);

  const cells = useMemo(() => {
    const n = view === "month" ? 42 : 30 * 7;
    return Array.from({ length: n }, (_, i) => shiftDate(from, i));
  }, [from, view]);

  function moveMonth(delta: number) {
    const d = new Date(first.getFullYear(), first.getMonth() + delta, 1);
    setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }

  const monthTotal = Object.entries(stats).reduce(
    (s, [d, v]) => (d.startsWith(cursor) ? s + v.studied + v.done : s),
    0,
  );

  return (
    <section className="rounded-[44px] bg-surface-container p-5 sm:p-7">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
            <CalendarDays className="text-primary" />
            学习日历
          </h2>
          <p className="text-xs text-on-surface-variant">
            颜色越深，当天学得越多；虚线圈是之后的复习计划
          </p>
        </div>
        <div className="flex rounded-full bg-surface-highest p-1">
          {(
            [
              ["month", "月历", CalendarDays],
              ["wall", "热力墙", Grid3x3],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setView(id)}
              className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-all duration-500 ${view === id ? "bg-primary text-on-primary shadow-sm" : "text-on-surface-variant"}`}
              style={{ transitionTimingFunction: "var(--spring)" }}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {view === "month" ? (
        <>
          <div className="mt-5 flex items-center justify-between">
            <button className="icon-btn" onClick={() => moveMonth(-1)} aria-label="上个月">
              <ChevronLeft />
            </button>
            <div className="text-center">
              <div className="text-lg font-extrabold">
                {first.getFullYear()}年{first.getMonth() + 1}月
              </div>
              <div className="text-xs text-on-surface-variant">本月学习 {monthTotal} 次</div>
            </div>
            <button className="icon-btn" onClick={() => moveMonth(1)} aria-label="下个月">
              <ChevronRight />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-on-surface-variant">
            {WEEK.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-1.5">
            {cells.map((d) => {
              const st = stats[d];
              const act = (st?.studied ?? 0) + (st?.done ?? 0);
              const inMonth = d.startsWith(cursor);
              const isToday = d === today;
              const isSel = d === selected;
              const pending = st?.pending ?? 0;
              return (
                <button
                  key={d}
                  onClick={() => setSelected(d)}
                  title={`${prettyDate(d)}：学习 ${act} 次，待复习 ${pending}`}
                  className={`heat-${heatLevel(act)} relative grid aspect-square place-items-center text-sm font-bold ${inMonth ? "" : "opacity-35"} ${pending > 0 && act === 0 ? "border-2 border-dashed border-primary" : ""}`}
                  style={{
                    borderRadius: isSel ? "50%" : "16px",
                    transform: isSel ? "scale(1.08)" : undefined,
                    outline: isToday ? "3px solid var(--md-tertiary)" : "none",
                    outlineOffset: 2,
                    transition:
                      "border-radius .5s var(--spring), transform .5s var(--spring), background-color .3s",
                  }}
                >
                  {parseDate(d).getDate()}
                  {pending > 0 && (
                    <span className="absolute -bottom-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-tertiary px-1 text-[9px] font-black leading-none text-on-tertiary">
                      {pending}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="mt-5 overflow-x-auto pb-2">
          <div className="inline-flex gap-2">
            <div className="grid grid-rows-7 gap-1 pt-0 text-[10px] font-bold text-on-surface-variant">
              {WEEK.map((w, i) => (
                <div key={w} className="grid h-4 place-items-center sm:h-[18px]" style={{ opacity: i % 2 === 0 ? 1 : 0 }}>
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-flow-col grid-rows-7 gap-1">
              {cells.map((d) => {
                const st = stats[d];
                const act = (st?.studied ?? 0) + (st?.done ?? 0);
                const pending = st?.pending ?? 0;
                return (
                  <button
                    key={d}
                    onClick={() => setSelected(d)}
                    title={`${d}：学习 ${act} 次，待复习 ${pending}`}
                    className={`heat-${heatLevel(act)} h-4 w-4 sm:h-[18px] sm:w-[18px] ${pending > 0 && act === 0 ? "border border-dashed border-primary" : ""}`}
                    style={{
                      borderRadius: d === selected ? "50%" : 6,
                      outline: d === today ? "2px solid var(--md-tertiary)" : "none",
                      outlineOffset: 1,
                      transition: "border-radius .4s var(--spring)",
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-semibold text-on-surface-variant">
        <span className="flex items-center gap-1.5">
          少
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className={`heat-${l} inline-block h-3.5 w-3.5 rounded-[5px]`} />
          ))}
          多
        </span>
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-3.5 w-3.5 rounded-[5px] border-2 border-dashed border-primary" />
          待复习
        </span>
        <span className="flex items-center gap-1.5">
          <i
            className="inline-block h-3.5 w-3.5 rounded-[5px]"
            style={{ outline: "2px solid var(--md-tertiary)" }}
          />
          今天
        </span>
      </div>

      <DayPanel date={selected} today={today} refreshKey={refreshKey} onChanged={onChanged} />
    </section>
  );
}

function DayPanel({
  date,
  today,
  refreshKey,
  onChanged,
}: {
  date: string;
  today: string;
  refreshKey: number;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<DayDetail | null>(null);
  useEffect(() => {
    let alive = true;
    api<DayDetail>(`/api/day?date=${date}`)
      .then((r) => alive && setDetail(r))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [date, refreshKey]);

  async function remove(id: string) {
    if (!confirm("删除这道题以及它的全部复习计划？")) return;
    await api(`/api/questions/${id}`, { method: "DELETE" });
    onChanged();
  }

  const isFuture = date > today;
  const empty = detail && !detail.studied.length && !detail.done.length && !detail.pending.length;

  return (
    <div className="mt-5 rounded-[32px] bg-surface-low p-5">
      <h3 className="text-base font-extrabold">
        {prettyDate(date)}
        {date === today && <span className="chip ml-2 bg-tertiary text-on-tertiary">今天</span>}
      </h3>

      {!detail && <div className="skeleton mt-3 h-12 rounded-2xl" />}
      {empty && (
        <p className="mt-2 text-sm text-on-surface-variant">
          {isFuture ? "这天还没有安排复习。" : "这天没有学习记录。"}
        </p>
      )}

      {detail && detail.studied.length > 0 && (
        <Group icon={<Plus size={16} />} title={`新学 ${detail.studied.length} 题`}>
          {detail.studied.map((q) => (
            <Row key={q.id} qtype={q.qtype} subject={q.subject} title={q.title}>
              <button
                className="icon-btn !h-9 !w-9 text-error"
                onClick={() => remove(q.id)}
                aria-label="删除题目"
              >
                <Trash2 size={16} />
              </button>
            </Row>
          ))}
        </Group>
      )}
      {detail && detail.done.length > 0 && (
        <Group icon={<CheckCircle2 size={16} />} title={`已复习 ${detail.done.length} 题`}>
          {detail.done.map((r) => (
            <Row key={r.reviewId} qtype={r.qtype} subject={r.subject} title={r.title} extra={`${ROUND_LABEL[r.round]}复习`} />
          ))}
        </Group>
      )}
      {detail && detail.pending.length > 0 && (
        <Group icon={<Clock size={16} />} title={`计划复习 ${detail.pending.length} 题`}>
          {detail.pending.map((r) => (
            <Row key={r.reviewId} qtype={r.qtype} subject={r.subject} title={r.title} extra={`${ROUND_LABEL[r.round]}复习`} />
          ))}
        </Group>
      )}
    </div>
  );
}

function Group({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-primary">
        {icon}
        {title}
      </div>
      <ul className="stagger space-y-1.5">{children}</ul>
    </div>
  );
}

function Row({
  qtype,
  subject,
  title,
  extra,
  children,
}: {
  qtype: string;
  subject: string;
  title: string;
  extra?: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface-container px-3 py-2">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[11px] font-bold ${typeTone(qtype)}`}>
        {qtype.slice(0, 2)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title || "（图片题目）"}</p>
        <p className="text-xs text-on-surface-variant">
          {subject}
          {extra ? ` · ${extra}` : ""}
        </p>
      </div>
      {children}
    </li>
  );
}

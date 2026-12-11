"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  CircleHelp,
  Loader2,
  ScanLine,
  Trash2,
  X,
} from "lucide-react";
import { MathText } from "./MathText";
import { ROUND_LABEL, api, prettyDate, relativeDay, type UploadResult } from "@/lib/client";

type Box = {
  id: number;
  /** 相对原图左上角、单位像素（原图坐标系） */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  text: string;
};

type Stage = "pick" | "upload" | "result";

const BOX_COLORS = [
  "var(--md-primary)",
  "var(--md-tertiary)",
  "var(--md-secondary)",
  "var(--md-error)",
];

export function CropSheet({
  dataUrl,
  width,
  height,
  today,
  onSaved,
  onClose,
}: {
  dataUrl: string;
  width: number;
  height: number;
  today: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage>("pick");
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [draft, setDraft] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [res, setRes] = useState<UploadResult | null>(null);
  const [texts, setTexts] = useState<string[]>([]);
  const [saved, setSaved] = useState<boolean[]>([]);
  const [open, setOpen] = useState<number | null>(0);
  const areaRef = useRef<HTMLDivElement>(null);
  const seq = useRef(1);
  const start = useRef<{ x: number; y: number } | null>(null);

  /** 屏幕坐标 → 原图像素坐标 */
  const toImage = useCallback(
    (clientX: number, clientY: number) => {
      const el = areaRef.current;
      if (!el) return { x: 0, y: 0 };
      const r = el.getBoundingClientRect();
      const sx = width / r.width;
      const sy = height / r.height;
      return {
        x: Math.max(0, Math.min(width, (clientX - r.left) * sx)),
        y: Math.max(0, Math.min(height, (clientY - r.top) * sy)),
      };
    },
    [width, height],
  );

  const onDown = (e: React.PointerEvent) => {
    if (stage !== "pick") return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = toImage(e.clientX, e.clientY);
    start.current = p;
    setDraft({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  };

  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const p = toImage(e.clientX, e.clientY);
    setDraft({ x1: start.current.x, y1: start.current.y, x2: p.x, y2: p.y });
  };

  const onUp = () => {
    if (!start.current || !draft) {
      start.current = null;
      return;
    }
    start.current = null;
    const w = Math.abs(draft.x2 - draft.x1);
    const h = Math.abs(draft.y2 - draft.y1);
    // 太小的拖动当作误触
    if (w < width * 0.04 || h < height * 0.02) {
      setDraft(null);
      return;
    }
    setBoxes((bs) => [
      ...bs,
      {
        id: seq.current++,
        x1: Math.min(draft.x1, draft.x2),
        y1: Math.min(draft.y1, draft.y2),
        x2: Math.max(draft.x1, draft.x2),
        y2: Math.max(draft.y1, draft.y2),
        text: "",
      },
    ]);
    setDraft(null);
  };

  async function submit() {
    if (!boxes.length || stage !== "pick") return;
    setStage("upload");
    setError("");
    try {
      const r = await api<UploadResult>("/api/upload", {
        method: "POST",
        body: JSON.stringify({
          image: dataUrl,
          width,
          height,
          today,
          crops: boxes.map((b) => ({ box: [b.x1, b.y1, b.x2, b.y2] })),
        }),
      });
      setRes(r);
      setTexts(r.questions.map((q) => q.content));
      setSaved(r.questions.map(() => true));
      setStage("result");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "识别失败，请重试");
      setStage("pick");
    }
  }

  async function saveText(i: number) {
    const q = res?.questions[i];
    if (!q) return;
    try {
      await api(`/api/questions/${q.id}`, {
        method: "PATCH",
        body: JSON.stringify({ content: texts[i] }),
      });
      setSaved((s) => s.map((v, k) => (k === i ? true : v)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
    }
  }

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface anim-sheet">
      <header className="flex items-center gap-3 px-4 py-3">
        <button className="icon-btn" onClick={onClose} aria-label="关闭" disabled={stage === "upload"}>
          <X />
        </button>
        <h2 className="flex-1 text-lg font-bold">
          {stage === "pick"
            ? boxes.length
              ? `已框选 ${boxes.length} 道题`
              : "框出要复习的题目"
            : stage === "upload"
              ? "正在识别…"
              : "核对识别结果"}
        </h2>
        {stage === "pick" && boxes.length > 0 && (
          <button className="chip bg-surface-highest" onClick={() => setBoxes([])}>
            重来
          </button>
        )}
      </header>

      <div className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pb-40">
        {/* ---------- 框选 ---------- */}
        {stage !== "result" && (
          <>
            {stage === "pick" && (
              <div className="mb-3 flex items-start gap-2 rounded-3xl bg-secondary-container p-4 text-sm text-on-secondary-container">
                <CircleHelp size={18} className="mt-0.5 shrink-0" />
                <p>
                  用手指在照片上**拖着画一个框**，把一道题框进去；一道题一个框，可以框多个。
                  框歪了就把那个框删掉重画 —— 我们不再自动猜题目边界。
                </p>
              </div>
            )}
            <div
              ref={areaRef}
              className="relative mx-auto select-none touch-none overflow-hidden rounded-3xl bg-surface-container"
              style={{ width: "100%", maxWidth: 520, lineHeight: 0 }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => {
                start.current = null;
                setDraft(null);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={dataUrl} alt="拍摄的题目" className="block h-auto w-full" draggable={false} />

              {boxes.map((b, i) => {
                const color = BOX_COLORS[i % 4];
                return (
                  <div
                    key={b.id}
                    className="absolute"
                    style={{
                      left: pct(b.x1, width),
                      top: pct(b.y1, height),
                      width: pct(b.x2 - b.x1, width),
                      height: pct(b.y2 - b.y1, height),
                      border: `2.5px solid ${color}`,
                      background: `color-mix(in srgb, ${color} 14%, transparent)`,
                      borderRadius: 10,
                    }}
                  >
                    <span
                      className="absolute -left-px -top-px rounded-br-lg px-1.5 text-xs font-black text-white"
                      style={{ background: color, lineHeight: "1.35" }}
                    >
                      {i + 1}
                    </span>
                    <button
                      className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-surface text-on-surface shadow"
                      style={{ border: `2px solid ${color}` }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => setBoxes((bs) => bs.filter((x) => x.id !== b.id))}
                      aria-label={`删除第 ${i + 1} 个框`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                );
              })}

              {draft && (
                <div
                  className="pointer-events-none absolute border-2 border-dashed border-primary bg-primary/10"
                  style={{
                    left: pct(Math.min(draft.x1, draft.x2), width),
                    top: pct(Math.min(draft.y1, draft.y2), height),
                    width: pct(Math.abs(draft.x2 - draft.x1), width),
                    height: pct(Math.abs(draft.y2 - draft.y1), height),
                    borderRadius: 10,
                  }}
                />
              )}

              {stage === "upload" && (
                <div className="absolute inset-0 grid place-items-center bg-black/35 backdrop-blur-[1px]">
                  <div className="scanline" />
                  <div className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-bold text-on-surface">
                    <Loader2 className="animate-spin" size={16} /> 正在识别 {boxes.length} 道题…
                  </div>
                </div>
              )}
            </div>

            {error && (
              <p className="mt-3 rounded-2xl bg-error-container px-4 py-3 text-sm text-on-error-container">
                {error}
              </p>
            )}

            {stage === "pick" && (
              <p className="mt-3 text-center text-xs text-on-surface-variant">
                框选范围尽量只圈住题目本身，别把手写答案圈进去。
              </p>
            )}
          </>
        )}

        {/* ---------- 结果（可修改）---------- */}
        {stage === "result" && res && (
          <div className="mt-1 space-y-3">
            <div className="flex items-center gap-3 rounded-[28px] bg-secondary-container p-4 text-on-secondary-container">
              <ScanLine size={22} className="shrink-0" />
              <div className="text-sm">
                <p className="font-extrabold">识别出 {res.questions.length} 道题</p>
                <p className="opacity-80">
                  引擎 {res.engine || "—"}。下面的文字可以直接改 —— 手写字迹、错字、多余的符号都可以删掉或补上。
                </p>
              </div>
            </div>

            {res.questions.map((q, i) => (
              <div key={q.id} className="overflow-hidden rounded-3xl bg-surface-container">
                <button
                  className="flex w-full items-center gap-2 px-4 py-3 text-left"
                  onClick={() => setOpen((v) => (v === i ? null : i))}
                >
                  <span
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black text-white"
                    style={{ background: BOX_COLORS[i % 4] }}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {texts[i]?.replace(/\s+/g, " ").slice(0, 40) || "（空）"}
                  </span>
                  {!saved[i] && <span className="chip bg-error-container text-on-error-container">未保存</span>}
                  <ChevronDown
                    size={18}
                    className="shrink-0 text-on-surface-variant transition-transform"
                    style={{ transform: open === i ? "rotate(180deg)" : "none" }}
                  />
                </button>

                {open === i && (
                  <div className="border-t border-outline-variant p-4">
                    <textarea
                      value={texts[i]}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTexts((t) => t.map((x, k) => (k === i ? v : x)));
                        setSaved((s) => s.map((x, k) => (k === i ? false : x)));
                      }}
                      rows={Math.min(12, Math.max(4, (texts[i] || "").split("\n").length + 2))}
                      className="w-full resize-y rounded-2xl border border-outline-variant bg-surface-lowest p-3 font-mono text-sm leading-relaxed text-on-surface outline-none focus:border-primary"
                      placeholder="这道题没识别出来？直接手打上去"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        className="btn btn-filled btn-sm"
                        onClick={() => saveText(i)}
                        disabled={saved[i]}
                      >
                        <Check size={16} /> {saved[i] ? "已保存" : "保存修改"}
                      </button>
                      <button
                        className="btn btn-text btn-sm text-error"
                        onClick={() => {
                          setTexts((t) => t.map((x, k) => (k === i ? "" : x)));
                          setSaved((s) => s.map((x, k) => (k === i ? false : x)));
                        }}
                      >
                        <Trash2 size={15} /> 清空
                      </button>
                      <span className="text-xs text-on-surface-variant">
                        公式写成 $x^2$ 会自动渲染成 x²
                      </span>
                    </div>
                    {texts[i]?.trim() && (
                      <div className="mt-3 rounded-2xl bg-surface-lowest p-3">
                        <p className="mb-1 text-[11px] font-bold text-on-surface-variant">预览</p>
                        <MathText
                          text={texts[i]}
                          className="block text-sm leading-relaxed text-on-surface"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            <div className="rounded-[28px] bg-primary-container p-4 text-on-primary-container">
              <p className="text-sm font-bold">
                {prettyDate(today)} 学习 · 已排好复习节点
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {res.schedule.map((s) => (
                  <div key={s.round} className="rounded-xl bg-surface-lowest/70 px-2.5 py-1.5 text-center text-on-surface">
                    <div className="text-[10px] font-bold text-primary">{ROUND_LABEL[s.round]}</div>
                    <div className="text-xs font-extrabold">
                      {s.scheduledDate.slice(5).replace("-", "/")}
                    </div>
                    <div className="text-[10px] text-on-surface-variant">
                      {relativeDay(s.scheduledDate, today)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ---------- 底部按钮 ---------- */}
      <footer className="mx-auto w-full max-w-2xl px-4 pb-6">
        {stage === "pick" ? (
          <button
            className="btn btn-filled btn-lg w-full"
            onClick={submit}
            disabled={!boxes.length}
          >
            <ScanLine /> {boxes.length ? `开始识别这 ${boxes.length} 道题` : "先在照片上框出题目"}
          </button>
        ) : stage === "result" ? (
          <button className="btn btn-filled btn-lg w-full" onClick={onClose}>
            <Check /> 完成
          </button>
        ) : null}
      </footer>
    </div>
  );
}

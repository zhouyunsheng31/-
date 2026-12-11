"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CalendarCheck,
  Check,
  ChevronDown,
  Image as ImageIcon,
  ScanLine,
  X,
} from "lucide-react";
import { Cookie, WavyProgress } from "./shapes";
import { MathText } from "./MathText";
import {
  ROUND_LABEL,
  api,
  compressImage,
  prettyDate,
  relativeDay,
  typeTone,
  type UploadResult,
} from "@/lib/client";

type Phase =
  | { kind: "scan"; dataUrl: string; w: number; h: number }
  | { kind: "result"; dataUrl: string; w: number; h: number; res: UploadResult }
  | { kind: "error"; dataUrl: string; w: number; h: number; msg: string };

const STEPS = ["上传图片", "OCR 识别文字", "智能分题分区", "编排复习日期"];
const BOX_COLORS = ["var(--md-primary)", "var(--md-tertiary)", "var(--md-secondary)", "var(--md-error)"];

export function UploadCard({
  today,
  onSaved,
}: {
  today: string;
  onSaved: () => void;
}) {
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [drag, setDrag] = useState(false);

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("请选择图片文件");
      return;
    }
    let img;
    try {
      img = await compressImage(file);
    } catch (e) {
      alert(e instanceof Error ? e.message : "读取图片失败");
      return;
    }
    const base = { dataUrl: img.dataUrl, w: img.width, h: img.height };
    setPhase({ kind: "scan", ...base });
    try {
      const res = await api<UploadResult>("/api/upload", {
        method: "POST",
        body: JSON.stringify({
          image: img.dataUrl,
          width: img.width,
          height: img.height,
          today,
        }),
      });
      setPhase({ kind: "result", ...base, res });
      onSaved();
    } catch (e) {
      setPhase({
        kind: "error",
        ...base,
        msg: e instanceof Error ? e.message : "上传失败，请重试",
      });
    }
  }

  return (
    <>
      <section
        className={`relative overflow-hidden bg-tertiary-container text-on-tertiary-container transition-transform duration-500 ${drag ? "scale-[1.02]" : ""}`}
        style={{ borderRadius: "20px 20px 44px 44px" }}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void handleFile(e.dataTransfer.files?.[0]);
        }}
      >
        <Cookie
          n={7}
          a={0.09}
          className="pointer-events-none absolute -bottom-12 -right-10 h-52 w-52 text-tertiary opacity-15"
        />
        <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <Cookie
            n={8}
            a={0.08}
            className="anim-float h-24 w-24 shrink-0 text-tertiary"
          >
            <Camera size={38} className="text-on-tertiary" />
          </Cookie>
          <div className="flex-1">
            <h2 className="text-2xl font-extrabold leading-tight tracking-tight">
              刚做完题？拍下来！
            </h2>
            <p className="mt-1 text-sm opacity-80">
              自动识别并分题，按艾宾浩斯曲线排好 1·2·4·7·15·30 天的复习。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-filled" onClick={() => camRef.current?.click()}>
                <Camera size={20} /> 拍照上传
              </button>
              <button className="btn btn-tonal" onClick={() => galRef.current?.click()}>
                <ImageIcon size={20} /> 从相册选
              </button>
            </div>
          </div>
        </div>
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={galRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </section>

      {phase && <ScanSheet phase={phase} today={today} onClose={() => setPhase(null)} />}
    </>
  );
}

function ScanSheet({
  phase,
  today,
  onClose,
}: {
  phase: Phase;
  today: string;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (phase.kind !== "scan") return;
    const t1 = setTimeout(() => setStep(1), 1200);
    const t2 = setTimeout(() => setStep(2), 7000);
    const t3 = setTimeout(() => setStep(3), 16000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [phase.kind]);

  const scanning = phase.kind === "scan";
  const res = phase.kind === "result" ? phase.res : null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface anim-sheet">
      <header className="flex items-center gap-3 px-4 py-3">
        <button className="icon-btn" onClick={onClose} aria-label="关闭" disabled={scanning}>
          <X />
        </button>
        <h2 className="text-lg font-bold">
          {scanning ? "正在扫描题目…" : phase.kind === "result" ? "识别完成" : "识别失败"}
        </h2>
      </header>

      <div className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pb-8">
        {/* 照片 + 扫描动画 */}
        <div className="grid place-items-center rounded-[36px] bg-surface-container p-3">
          <div
            className="relative inline-block max-w-full overflow-hidden rounded-[28px]"
            style={{ lineHeight: 0 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={phase.dataUrl}
              alt="拍摄的题目"
              className="block max-h-[52vh] w-auto max-w-full"
              style={{ filter: scanning ? "saturate(0.85) brightness(0.95)" : "none" }}
            />
            {scanning && (
              <>
                <div className="scanline" />
                {["left-3 top-3 border-l-4 border-t-4 rounded-tl-2xl", "right-3 top-3 border-r-4 border-t-4 rounded-tr-2xl", "left-3 bottom-3 border-b-4 border-l-4 rounded-bl-2xl", "right-3 bottom-3 border-b-4 border-r-4 rounded-br-2xl"].map((c) => (
                  <span key={c} className={`absolute h-9 w-9 border-primary ${c}`} />
                ))}
              </>
            )}
            {res?.questions.map((q, i) =>
              q.bbox ? (
                <div
                  key={q.id}
                  className="absolute"
                  style={{
                    left: `${q.bbox[0] / 10}%`,
                    top: `${q.bbox[1] / 10}%`,
                    width: `${(q.bbox[2] - q.bbox[0]) / 10}%`,
                    height: `${(q.bbox[3] - q.bbox[1]) / 10}%`,
                    border: `3px solid ${BOX_COLORS[i % 4]}`,
                    background: `color-mix(in srgb, ${BOX_COLORS[i % 4]} 14%, transparent)`,
                    borderRadius: 12,
                    animation: `box-in 0.5s var(--spring) ${i * 0.12}s both`,
                  }}
                >
                  <span
                    className="absolute -left-px -top-px grid h-7 min-w-7 place-items-center rounded-br-xl px-1.5 text-xs font-black text-white"
                    style={{ background: BOX_COLORS[i % 4], lineHeight: 1 }}
                  >
                    {i + 1}
                  </span>
                </div>
              ) : null,
            )}
          </div>
        </div>

        {scanning && (
          <div className="mt-6 rounded-[32px] bg-primary-container p-5 text-on-primary-container anim-pop">
            <WavyProgress value={1} indeterminate />
            <ol className="mt-4 space-y-2.5">
              {STEPS.map((s, i) => (
                <li
                  key={s}
                  className={`flex items-center gap-3 text-sm font-semibold transition-opacity ${i > step ? "opacity-40" : ""}`}
                >
                  <span
                    className={`grid h-7 w-7 place-items-center rounded-full text-xs ${i < step ? "bg-primary text-on-primary" : i === step ? "bg-primary text-on-primary animate-pulse" : "bg-surface-lowest/60"}`}
                  >
                    {i < step ? <Check size={15} /> : i + 1}
                  </span>
                  {s}
                  {i === step && "…"}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs opacity-70">
              识别通常需要 10–40 秒，请不要关闭页面。
            </p>
          </div>
        )}

        {phase.kind === "error" && (
          <div className="mt-6 rounded-[32px] bg-error-container p-5 text-on-error-container anim-pop">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle /> 出了点问题
            </div>
            <p className="mt-2 text-sm">{phase.msg}</p>
            <button className="btn btn-filled mt-4" onClick={onClose}>
              返回重试
            </button>
          </div>
        )}

        {res && (
          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-3 rounded-[32px] bg-secondary-container p-5 text-on-secondary-container anim-pop">
              <Cookie n={8} className="h-14 w-14 shrink-0 text-secondary">
                <ScanLine className="text-on-secondary" />
              </Cookie>
              <div className="text-sm">
                <p className="text-lg font-extrabold">
                  {res.fallback
                    ? "已保存整页，进入复习计划"
                    : `识别出 ${res.questions.length} 道题`}
                </p>
                <p className="opacity-80">
                  引擎：{res.engine || "—"}
                  {res.fallback ? "（未能自动分题，复习时将展示原图）" : ""}
                </p>
              </div>
            </div>

            <p className="px-2 text-xs text-on-surface-variant">
              点开任意一题可以核对全文；复习时会展示下面框出的区域。
            </p>

            <ul className="stagger space-y-2">
              {res.questions.map((q, i) => (
                <QuestionRow key={q.id} q={q} i={i} />
              ))}
            </ul>

            <div className="rounded-[32px] bg-primary-container p-5 text-on-primary-container anim-pop">
              <div className="flex items-center gap-2 font-bold">
                <CalendarCheck size={20} /> 已自动规划复习日期
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {res.schedule.map((s) => (
                  <div
                    key={s.round}
                    className="rounded-2xl bg-surface-lowest/70 px-3 py-2 text-center text-on-surface"
                  >
                    <div className="text-[10px] font-bold text-primary">{ROUND_LABEL[s.round]}</div>
                    <div className="text-sm font-extrabold">{s.scheduledDate.slice(5).replace("-", "/")}</div>
                    <div className="text-[10px] text-on-surface-variant">
                      {relativeDay(s.scheduledDate, today)}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs opacity-75">{prettyDate(today)} 学习 → 遗忘曲线节点复习</p>
            </div>

            <button className="btn btn-filled btn-lg w-full" onClick={onClose}>
              <Check /> 完成
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function QuestionRow({
  q,
  i,
}: {
  q: UploadResult["questions"][number];
  i: number;
}) {
  const [open, setOpen] = useState(false);
  const body = q.content || q.title || "（图片题目）";
  return (
    <li className="overflow-hidden rounded-3xl bg-surface-container">
      <button
        className="flex w-full items-start gap-2 p-4 text-left"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span
          className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black text-white"
          style={{ background: BOX_COLORS[i % 4] }}
        >
          {i + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={`chip ${typeTone(q.qtype)}`}>{q.qtype}</span>
            <span className="chip bg-surface-highest">{q.subject}</span>
          </span>
          {open ? (
            <MathText
              text={body}
              className="mt-2 block text-sm leading-relaxed text-on-surface-variant"
            />
          ) : (
            <span className="mt-2 line-clamp-2 block text-sm text-on-surface-variant">
              {body}
            </span>
          )}
        </span>
        <ChevronDown
          size={18}
          className="mt-1 shrink-0 text-on-surface-variant transition-transform"
          style={{ transform: open ? "rotate(180deg)" : "none" }}
        />
      </button>
    </li>
  );
}

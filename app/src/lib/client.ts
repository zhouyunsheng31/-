import type { ReviewItem } from "@/lib/queries";

export type { ReviewItem };
export type Bbox = [number, number, number, number];
export type User = { id: string; username: string | null; isGuest: boolean };

export type HomeData = {
  user: User | null;
  due: ReviewItem[];
  doneToday: number;
  totalQuestions: number;
  streak: number;
  upcoming: number;
};

export type DayQuestion = {
  id: string;
  subject: string;
  qtype: string;
  title: string;
  content: string;
  bbox: Bbox | null;
  photoId: string | null;
  photoW: number;
  photoH: number;
};

export type DayDetail = {
  studied: DayQuestion[];
  done: ReviewItem[];
  pending: ReviewItem[];
};

export type UploadResult = {
  photoId: string;
  engine: string;
  fallback: boolean;
  warning?: string;
  blocks: { label: string; bbox: Bbox }[];
  questions: {
    id: string;
    idx: number;
    subject: string;
    qtype: string;
    title: string;
    content: string;
    bbox: Bbox | null;
  }[];
  schedule: { round: number; scheduledDate: string }[];
  user: User;
};

export function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function fmtDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr() {
  return fmtDate(new Date());
}

export function parseDate(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function shiftDate(s: string, days: number) {
  const d = parseDate(s);
  d.setDate(d.getDate() + days);
  return fmtDate(d);
}

export function daysBetween(a: string, b: string) {
  return Math.round((parseDate(a).getTime() - parseDate(b).getTime()) / 86400000);
}

export function relativeDay(date: string, today: string) {
  const n = daysBetween(date, today);
  if (n === 0) return "今天";
  if (n === 1) return "明天";
  if (n === 2) return "后天";
  if (n === -1) return "昨天";
  if (n < 0) return `${-n}天前`;
  return `${n}天后`;
}

export function prettyDate(s: string) {
  const d = parseDate(s);
  const w = "日一二三四五六"[d.getDay()];
  return `${d.getMonth() + 1}月${d.getDate()}日 周${w}`;
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `请求失败 (${res.status})`);
  return data as T;
}

export function typeTone(qtype: string) {
  switch (qtype) {
    case "选择题":
      return "bg-primary-container text-on-primary-container";
    case "填空题":
      return "bg-secondary-container text-on-secondary-container";
    case "判断题":
      return "bg-tertiary-container text-on-tertiary-container";
    default:
      return "bg-surface-highest text-on-surface";
  }
}

export function heatLevel(n: number) {
  if (n <= 0) return 0;
  if (n <= 2) return 1;
  if (n <= 5) return 2;
  if (n <= 9) return 3;
  return 4;
}

export const ROUND_LABEL = ["", "第1次", "第2次", "第3次", "第4次", "第5次", "第6次"];

/** 读取图片 → 缩放到长边 ≤1600 → JPEG dataURL */
export function compressImage(
  file: File,
  maxSide = 1600,
  quality = 0.82,
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("无法处理图片"));
        return;
      }
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve({ dataUrl: canvas.toDataURL("image/jpeg", quality), width: w, height: h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法读取这张图片"));
    };
    img.src = url;
  });
}

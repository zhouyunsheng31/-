import type { Bbox } from "@/lib/client";

/** 用 CSS 背景从整张照片里裁出某一道题的区域 */
export function QuestionImage({
  photoId,
  bbox,
  photoW,
  photoH,
  className = "",
  pad = 10,
}: {
  photoId: string | null;
  bbox: Bbox | null;
  photoW: number;
  photoH: number;
  className?: string;
  pad?: number;
}) {
  if (!photoId) return null;
  let [x1, y1, x2, y2] = bbox ?? [0, 0, 1000, 1000];
  if (bbox) {
    x1 = Math.max(0, x1 - pad);
    y1 = Math.max(0, y1 - pad);
    x2 = Math.min(1000, x2 + pad);
    y2 = Math.min(1000, y2 + pad);
  }
  const fx = Math.max(0.05, (x2 - x1) / 1000);
  const fy = Math.max(0.03, (y2 - y1) / 1000);
  const aspect = (fx * photoW) / (fy * photoH);
  const px = fx >= 0.999 ? 0 : (x1 / (1000 - (x2 - x1))) * 100;
  const py = fy >= 0.999 ? 0 : (y1 / (1000 - (y2 - y1))) * 100;
  return (
    <div
      role="img"
      aria-label="题目截图"
      className={`w-full bg-white ${className}`}
      style={{
        aspectRatio: String(aspect),
        backgroundImage: `url(/api/photos/${photoId})`,
        backgroundSize: `${100 / fx}% ${100 / fy}%`,
        backgroundPosition: `${px}% ${py}%`,
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}

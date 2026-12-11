"use client";

import { useRef, useState } from "react";
import { Camera, Image as ImageIcon } from "lucide-react";
import { Cookie } from "./shapes";
import { CropSheet } from "./CropSheet";
import { compressImage } from "@/lib/client";

type Shot = { dataUrl: string; w: number; h: number };

export function UploadCard({
  today,
  onSaved,
}: {
  today: string;
  onSaved: () => void;
}) {
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [shot, setShot] = useState<Shot | null>(null);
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
    setShot({ dataUrl: img.dataUrl, w: img.width, h: img.height });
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
              拍完用手指框出每道题，自动识别文字，按 1·2·4·7·15·30 天排复习。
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

      {shot && (
        <CropSheet
          dataUrl={shot.dataUrl}
          width={shot.w}
          height={shot.h}
          today={today}
          onSaved={onSaved}
          onClose={() => setShot(null)}
        />
      )}
    </>
  );
}

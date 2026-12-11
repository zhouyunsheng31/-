import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { buildThemeCss } from "@/lib/themes";

export const metadata: Metadata = {
  title: "百题斩 · 拍题、识题、按遗忘曲线复习",
  description:
    "拍照上传错题，OCR 自动分题，按艾宾浩斯遗忘曲线自动编排复习计划。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#6750A4",
};

const themeCss = buildThemeCss();

// 首屏前同步应用主题，避免闪烁
const bootScript = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('bbz-theme')||'violet';var m=localStorage.getItem('bbz-mode')||'auto';var dark=m==='dark'||(m==='auto'&&window.matchMedia('(prefers-color-scheme: dark)').matches);d.setAttribute('data-theme',t);if(dark)d.setAttribute('data-mode','dark');else d.removeAttribute('data-mode');}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" data-theme="violet" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}

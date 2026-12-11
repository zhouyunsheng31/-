"use client";

import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";

/**
 * 把 OCR 出来的文本渲染出来，数学公式走 KaTeX：
 *   $...$ 与 \(...\)    行内公式
 *   $$...$$  与 \[...\] 独立公式
 *   单行整段被 \[...\] 包住时按 display 模式居中
 * 其余按纯文本渲染，换行原样保留。渲染失败时退回原始文本。
 */

type Part = { k: "text" | "math" | "dmath"; v: string };

function splitMath(input: string): Part[] {
  const parts: Part[] = [];
  let i = 0;
  let buf = "";
  const pushText = () => {
    if (buf) {
      parts.push({ k: "text", v: buf });
      buf = "";
    }
  };
  while (i < input.length) {
    const ch = input[i];
    if (ch === "\\" && (input[i + 1] === "(" || input[i + 1] === "[")) {
      const close = input[i + 1] === "(" ? "\\)" : "\\]";
      const end = input.indexOf(close, i + 2);
      if (end > 0) {
        pushText();
        parts.push({
          k: input[i + 1] === "(" ? "math" : "dmath",
          v: input.slice(i + 2, end),
        });
        i = end + close.length;
        continue;
      }
    }
    if (ch === "$") {
      const disp = input[i + 1] === "$";
      const marker = disp ? "$$" : "$";
      const start = i + marker.length;
      let end = -1;
      for (let j = start; j < input.length; j++) {
        if (input[j] === "\\") {
          j++;
          continue;
        }
        if (input.startsWith(marker, j)) {
          end = j;
          break;
        }
      }
      // 只有一个 $ 且后面没有配对 → 当作普通文本（价格、$ 符号等）
      if (end > start) {
        pushText();
        parts.push({ k: disp ? "dmath" : "math", v: input.slice(start, end) });
        i = end + marker.length;
        continue;
      }
    }
    buf += ch;
    i++;
  }
  pushText();
  return parts;
}

function renderMath(tex: string, displayMode: boolean): string | null {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: "html",
    });
  } catch {
    return null;
  }
}

export function MathText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const parts = useMemo(() => splitMath(text ?? ""), [text]);
  return (
    <span className={`math-text whitespace-pre-wrap ${className}`}>
      {parts.map((p, i) => {
        if (p.k === "text") return <span key={i}>{p.v}</span>;
        const display = p.k === "dmath";
        const html = renderMath(p.v, display);
        if (html === null) return <span key={i}>{p.v}</span>;
        return (
          <span
            key={i}
            className={display ? "math-display block my-2 text-center" : "math-inline"}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}

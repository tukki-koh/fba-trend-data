"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

/**
 * サービス名どおりの「レーダー」。回転するスイープが通過した位置に
 * 商品を表す点（ブリップ）が灯り、ゆっくり減衰して消える。
 *
 * 実装メモ
 * - canvas 1枚。DOM要素を大量に動かさないので描画負荷が一定
 * - 画面外・別タブでは requestAnimationFrame が止まるので電池を食わない
 * - 動きを減らす設定の人には、回転を止めて「точ灯った状態」を1枚だけ描く
 *   （真っ黒な円が残ると意味が通じないため、消すのではなく静止画にする）
 * - ここに出る点は世界観の演出であって実データではない。件数などの
 *   数字は一切書かない
 */
export default function RadarScope({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;
    let cx = 0;
    let cy = 0;
    let radius = 0;

    // 決め打ちの乱数（毎回同じ配置にして、再描画でちらつかせない）
    let seed = 20260207;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // 角度・距離・大きさを持つ「商品」。スイープが通ると光る
    const blips = Array.from({ length: 22 }, () => ({
      a: rnd() * Math.PI * 2,
      r: 0.22 + rnd() * 0.72,
      size: 1.6 + rnd() * 2.2,
      lit: 0,
      strong: rnd() > 0.72, // 一部だけ強く光らせて単調さを避ける
    }));

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = w / 2;
      cy = h / 2;
      // レイアウト確定前や極小表示では負になり、arc() が IndexSizeError を投げる
      radius = Math.max(0, Math.min(w, h) / 2 - 6);
    }

    const AMBER = "251, 191, 36"; // amber-400

    function grid() {
      if (radius <= 0) return;
      ctx!.save();
      ctx!.strokeStyle = `rgba(${AMBER}, 0.16)`;
      ctx!.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        ctx!.beginPath();
        ctx!.arc(cx, cy, (radius * i) / 4, 0, Math.PI * 2);
        ctx!.stroke();
      }
      ctx!.strokeStyle = `rgba(${AMBER}, 0.1)`;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        ctx!.beginPath();
        ctx!.moveTo(cx, cy);
        ctx!.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
        ctx!.stroke();
      }
      ctx!.restore();
    }

    function drawBlips() {
      for (const b of blips) {
        if (b.lit <= 0.01) continue;
        const x = cx + Math.cos(b.a) * b.r * radius;
        const y = cy + Math.sin(b.a) * b.r * radius;
        const alpha = b.lit * (b.strong ? 1 : 0.65);
        const glow = ctx!.createRadialGradient(x, y, 0, x, y, b.size * 6);
        glow.addColorStop(0, `rgba(${AMBER}, ${alpha * 0.9})`);
        glow.addColorStop(1, `rgba(${AMBER}, 0)`);
        ctx!.fillStyle = glow;
        ctx!.beginPath();
        ctx!.arc(x, y, b.size * 6, 0, Math.PI * 2);
        ctx!.fill();

        ctx!.fillStyle = `rgba(255, 237, 190, ${alpha})`;
        ctx!.beginPath();
        ctx!.arc(x, y, b.size, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    function drawStatic() {
      ctx!.clearRect(0, 0, w, h);
      grid();
      for (const b of blips) b.lit = b.strong ? 0.95 : 0.55;
      drawBlips();
    }

    let angle = -Math.PI / 2;
    let last = performance.now();

    function frame(now: number) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (radius <= 0) {
        raf = requestAnimationFrame(frame);
        return;
      }
      angle += dt * 0.9; // 1周およそ7秒
      if (angle > Math.PI * 2) angle -= Math.PI * 2;

      ctx!.clearRect(0, 0, w, h);
      grid();

      // スイープの扇（進行方向の後ろに尾を引く）
      const tail = Math.PI / 2.2;
      // createConicGradient が無い環境（古いSafari等）では扇を省き、
      // 先端のラインとブリップだけで成立させる
      const sweep =
        typeof ctx!.createConicGradient === "function"
          ? ctx!.createConicGradient(angle - tail, cx, cy)
          : null;
      if (sweep) {
        sweep.addColorStop(0, `rgba(${AMBER}, 0)`);
        sweep.addColorStop(tail / (Math.PI * 2), `rgba(${AMBER}, 0.30)`);
        sweep.addColorStop(tail / (Math.PI * 2) + 0.001, `rgba(${AMBER}, 0)`);
        ctx!.fillStyle = sweep;
        ctx!.beginPath();
        ctx!.moveTo(cx, cy);
        ctx!.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx!.fill();
      }

      // スイープの先端のライン
      ctx!.strokeStyle = `rgba(${AMBER}, 0.75)`;
      ctx!.lineWidth = 1.5;
      ctx!.beginPath();
      ctx!.moveTo(cx, cy);
      ctx!.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx!.stroke();

      // スイープが通過した点を灯し、以降ゆっくり減衰させる
      for (const b of blips) {
        let diff = angle - b.a;
        while (diff < 0) diff += Math.PI * 2;
        while (diff > Math.PI * 2) diff -= Math.PI * 2;
        if (diff < 0.06) b.lit = 1;
        else b.lit = Math.max(0, b.lit - dt * 0.22);
      }
      drawBlips();

      raf = requestAnimationFrame(frame);
    }

    const ro = new ResizeObserver(() => {
      resize();
      if (reduce) drawStatic();
    });
    ro.observe(canvas);
    resize();

    if (reduce) {
      drawStatic();
    } else {
      raf = requestAnimationFrame(frame);
    }

    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduce]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

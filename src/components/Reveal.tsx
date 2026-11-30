"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/**
 * スクロールで一度だけ浮かび上がる。
 *
 * - 動かすのは transform と opacity だけ。高さを変えないのでレイアウトがずれない（CLS 0）
 * - 動きを減らす設定の人には、アニメーションを一切かけずそのまま描く。
 *   （opacity:0 のまま残って本文が消える事故を防ぐため、ラップごと外す）
 * - once: true なので上下にスクロールしても再生し直さない
 */
export default function Reveal({
  children,
  delay = 0,
  y = 20,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      // しきい値は 0（少しでも画面に入れば出す）。
      // 20%＋下マージンで判定していたとき、背の高いセクションを勢いよく
      // 通過すると条件を満たさず opacity:0 のまま本文が消えることがあった。
      // 販促ページで中身が見えないのは致命的なので、演出より確実さを優先する。
      viewport={{ once: true, amount: 0 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

"use client";

import { motion, useReducedMotion } from "motion/react";

/**
 * 「売れ筋ランキング」を横棒で見せる図。画面に入ると左から伸びる。
 *
 * ここに出す順位と割合は、ランキングの見え方を示すための図解であって
 * 実測値ではない。商品名や価格のような具体値は書かない（誤解を招くため）。
 *
 * - 動かすのは transform(scaleX) だけ。width を動かすとレイアウトが
 *   毎フレーム再計算されて重くなる
 * - 動きを減らす設定では最初から伸びた状態で描く
 */
const BARS = [
  { rank: 1, w: 100 },
  { rank: 2, w: 82 },
  { rank: 3, w: 71 },
  { rank: 4, w: 58 },
  { rank: 5, w: 44 },
];

export default function RankBars({ className }: { className?: string }) {
  const reduce = useReducedMotion();

  return (
    <div className={className} aria-hidden="true">
      <div className="space-y-3">
        {BARS.map((b, i) => (
          <div key={b.rank} className="flex items-center gap-3">
            <span className="w-5 shrink-0 text-right font-mono text-xs text-stone-500">
              {b.rank}
            </span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="h-full origin-left rounded-full bg-gradient-to-r from-amber-500 to-amber-300"
                style={{ width: `${b.w}%` }}
                initial={reduce ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true, amount: 0 }}
                transition={{
                  duration: 0.8,
                  delay: reduce ? 0 : 0.08 * i,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

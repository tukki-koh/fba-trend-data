"use client";

import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";

/**
 * 画面に入ったら 0 から目標値まで数える。
 *
 * - 文字数が変わると行が揺れるので、最初から最終値と同じ桁数ぶんの幅を
 *   確保する（tabular-nums ＋ 最終値を透明で重ねる）。レイアウトが動かない
 * - 動きを減らす設定では最初から最終値を出す
 * - 一度だけ。戻ってきたときに数え直さない
 */
export default function CountUp({
  to,
  prefix = "",
  suffix = "",
  duration = 1.1,
  className,
}: {
  to: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0 });
  const reduce = useReducedMotion();
  const [animated, setAnimated] = useState(0);

  // 動きを減らす設定では state を使わず最終値をそのまま出す。
  // 効果の中で setState すると react-hooks/set-state-in-effect に触れるため。
  const value = reduce ? to : animated;

  useEffect(() => {
    if (reduce || !inView) return;

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / (duration * 1000), 1);
      // 終わりに向かって減速（easeOutCubic）。等速だと機械的に見える
      const eased = 1 - Math.pow(1 - p, 3);
      setAnimated(Math.round(to * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduce, to, duration]);

  return (
    <span ref={ref} className={className}>
      {/* 最終値を透明で敷いて幅を固定し、数えている間に桁が増えても行がずれないようにする */}
      <span className="relative inline-grid">
        <span aria-hidden className="invisible col-start-1 row-start-1 tabular-nums">
          {prefix}
          {to.toLocaleString("ja-JP")}
          {suffix}
        </span>
        <span className="col-start-1 row-start-1 tabular-nums">
          {prefix}
          {value.toLocaleString("ja-JP")}
          {suffix}
        </span>
      </span>
    </span>
  );
}

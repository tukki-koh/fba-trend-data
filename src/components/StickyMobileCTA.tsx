"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Gift, ArrowRight } from "lucide-react";

/**
 * モバイル専用の追従CTAバー。
 * Amazonのスマホ商品ページが「カートに入れる」を画面下部に固定し、
 * スクロール位置に関わらず購入導線を常に1タップ以内に置いているのを手本にした。
 * ヒーローを通り過ぎてから表示し、ファーストビューの邪魔をしない。
 *
 * 主ボタンは「無料サンプル」。初見の訪問者にいきなり月額を主導線として出すと、
 * 中身を見る前に決めさせることになり取りこぼす。無料サンプル→メール登録が
 * 実際の入口なので、そちらをアンバーで主役にし、料金は副次に置く。
 */
export default function StickyMobileCTA() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // スクロールのたびに setState すると再描画が増えるので1フレームにまとめ、
    // 表示状態が変わるときだけ更新する。
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const next = window.scrollY > 640;
        setVisible((prev) => (prev === next ? prev : next));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      aria-hidden={!visible}
      className={`sm:hidden fixed inset-x-0 bottom-0 z-50 transition-transform duration-300 motion-reduce:transition-none ${
        visible ? "translate-y-0" : "translate-y-full"
      }`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-3 mb-3 flex items-center gap-2 rounded-2xl border border-stone-200 bg-white/95 p-2 shadow-lg shadow-stone-400/30 backdrop-blur">
        <a
          href="#free-sample"
          tabIndex={visible ? 0 : -1}
          className="flex-[1.4] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-3.5 text-sm font-bold text-white shadow-md shadow-amber-900/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          <Gift size={15} /> 無料サンプルを見る <ArrowRight size={15} className="opacity-70" />
        </a>
        <Link
          href="#pricing"
          tabIndex={visible ? 0 : -1}
          className="shrink-0 inline-flex items-center justify-center rounded-xl border border-stone-200 px-3 py-3.5 text-sm font-semibold text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400"
        >
          料金
        </Link>
      </div>
    </div>
  );
}

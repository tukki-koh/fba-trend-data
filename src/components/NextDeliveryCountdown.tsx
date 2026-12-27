"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

// 手本: Netflix の「次のエピソードまであと◯日」カウントダウン。
// 配信が「来るとわかっている」ことを数字で見せ、今すぐ登録する理由を作る。
// 誇張を避けるため、対象は実際の配信時刻（毎週月曜 AM7:00 JST）そのもの。

// 月曜07:00 JST = 日曜22:00 UTC（JSTはUTC+9固定で夏時間なし）
function getNextDeliveryUTC(now: Date): Date {
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 22, 0, 0, 0));
  const daysUntilSunday = (0 - now.getUTCDay() + 7) % 7;
  target.setUTCDate(target.getUTCDate() + daysUntilSunday);
  if (target.getTime() <= now.getTime()) {
    target.setUTCDate(target.getUTCDate() + 7);
  }
  return target;
}

function formatRemaining(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}日 ${hours}時間`;
  if (hours > 0) return `${hours}時間 ${minutes}分`;
  return `${minutes}分`;
}

export default function NextDeliveryCountdown() {
  // サーバーとクライアントで値がずれるため、マウント後にだけ計算する
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    const update = () => setLabel(formatRemaining(getNextDeliveryUTC(new Date()).getTime() - Date.now()));
    update();
    const id = setInterval(update, 30_000);
    return () => clearInterval(id);
  }, []);

  if (!label) return null;

  return (
    <div className="mb-5 inline-flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm">
      <Clock size={15} className="text-amber-400 shrink-0" />
      <span className="text-stone-300">
        次の配信まで <span className="font-mono font-bold text-amber-300 tabular-nums">{label}</span>
        <span className="hidden sm:inline">　今から始めれば、次はこれだけで届きます</span>
      </span>
    </div>
  );
}

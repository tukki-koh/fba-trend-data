"use client";
import { useState } from "react";
import { ArrowRight, CheckCircle, Loader2, Mail, CalendarClock } from "lucide-react";
import { track } from "@vercel/analytics";

export default function FreeSampleForm({ source = "free_sample" }: { source?: string }) {
  const [email, setEmail]     = useState("");
  const [status, setStatus]   = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    setStatus("loading");
    try {
      const res = await fetch("/api/free-sample", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          source,
          landingPath: typeof window !== "undefined" ? window.location.pathname : null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatus("success");
        // 登録の到達を数える。どのフォームから来たかも一緒に送る。
        track("free_sample_signup", { source });
        setMessage(data.message ?? "送信しました！");
      } else {
        setStatus("error");
        setMessage(data.error ?? "エラーが発生しました");
      }
    } catch {
      setStatus("error");
      setMessage("通信エラーが発生しました。再度お試しください。");
    }
  }

  if (status === "success") {
    // Duolingo流「次に何が起きるかを具体的に示す」設計を移植。
    // 送信後の「本当に届く？」という不安を、抽象的な完了表示ではなく
    // 具体的な2ステップのタイムラインで解消し、離脱・迷惑メール化を防ぐ。
    return (
      // ダーク基調に合わせた配色。以前はライトテーマの green-50/700 のままで、
      // 暗背景では文字が読めなくなっていた。
      <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.07] p-8 text-center">
        <CheckCircle size={48} className="mx-auto mb-4 text-emerald-400" />
        <p className="mb-2 text-lg font-bold text-white">送信しました</p>
        <p className="text-sm leading-relaxed text-stone-300">{message}</p>

        <div className="mx-auto mt-6 max-w-xs space-y-3 text-left">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white">1</div>
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-white"><Mail size={14} /> 数分以内</p>
              <p className="text-xs text-stone-400">確認メールが届きます</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 text-xs font-bold text-emerald-200">2</div>
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-white"><CalendarClock size={14} /> 次の月曜 7:00</p>
              <p className="text-xs text-stone-400">サンプルレポートが届きます</p>
            </div>
          </div>
        </div>

        <p className="mt-5 text-xs text-stone-400">
          メールが届かない場合は迷惑メールフォルダをご確認ください
        </p>

        {/* サンプルを待つ間に料金を見てもらう。押し売りにならないよう控えめな副次リンク。
            有料を主ボタンにはしない（顧客ゼロの段階で初見客に月額を迫らない方針）。 */}
        <a
          href="#pricing"
          className="mt-6 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-amber-300 hover:underline
                     focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          届くまでに料金を見ておく
          <ArrowRight size={14} className="opacity-70" />
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-md mx-auto">
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="メールアドレスを入力"
          className="flex-1 px-5 py-4 rounded-full border border-white/15 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/40 focus:outline-none text-white placeholder:text-stone-400 text-base transition-colors bg-white/[0.06]"
          disabled={status === "loading"}
        />
        <button
          type="submit"
          // 未入力でも押せるままにする（灰色に沈むと「使えない」と読まれる）。
          // 空送信は input の required が弾く。
          disabled={status === "loading"}
          className="inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-bold px-7 py-4 rounded-full transition-colors whitespace-nowrap"
        >
          {status === "loading" ? (
            <><Loader2 size={18} className="animate-spin" /> 送信中…</>
          ) : (
            <>無料で受け取る <ArrowRight size={18} /></>
          )}
        </button>
      </div>
      {status === "error" && (
        <p className="text-red-500 text-sm mt-2 text-center">{message}</p>
      )}
      <p className="text-xs text-stone-400 mt-3 text-center">
        クレジットカード不要・配信停止はいつでも可能
      </p>
    </form>
  );
}

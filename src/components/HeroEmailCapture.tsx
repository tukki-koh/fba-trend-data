"use client";
import { useState } from "react";
import { ArrowRight, Gift, CheckCircle, Loader2 } from "lucide-react";
import { track } from "@vercel/analytics";

export default function HeroEmailCapture({ source = "hero" }: { source?: string }) {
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
    return (
      <div className="inline-flex items-center justify-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-base font-semibold px-7 py-4 rounded-full">
        <CheckCircle size={18} /> 届きます！受信箱をご確認ください
      </div>
    );
  }

  return (
    <div>
      {/* ヒーロー唯一の操作。送信ボタンは主導線なのでアンバーで塗る
          （以前は白＝副次的な見た目で、横のジャンプリンクに主役を取られていた）。
          shrink-0 を外し min-w-0 を付けて、狭い画面でも押し出されないようにする。 */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
        <label htmlFor="hero-email" className="sr-only">メールアドレス</label>
        <input
          id="hero-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="メールアドレスを入力"
          disabled={status === "loading"}
          className="min-w-0 px-5 py-4 rounded-full border border-stone-200 bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-100 focus:outline-none text-stone-900 text-base transition-colors w-full sm:w-64"
        />
        <button
          type="submit"
          // 未入力でも押せるままにする。初手から灰色に沈んだ主ボタンは
          // 「使えない」と読まれて離脱を生む。空送信は input の required が弾く。
          disabled={status === "loading"}
          className="min-w-0 inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-white disabled:opacity-70 text-base font-bold px-7 py-4 rounded-full transition-colors shadow-xl shadow-amber-900/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          {status === "loading" ? (
            <><Loader2 size={18} className="animate-spin" /> 送信中</>
          ) : (
            <><Gift size={18} /> <span className="truncate">無料サンプルを受け取る</span> <ArrowRight size={14} className="opacity-70 shrink-0" /></>
          )}
        </button>
      </form>
      {/* ヒーローは暗い写真背景なので、明るい赤で可読性を確保 */}
      {status === "error" && (
        <p className="text-red-300 text-xs mt-2 [text-shadow:0_1px_8px_rgba(0,0,0,0.7)]">{message}</p>
      )}
    </div>
  );
}

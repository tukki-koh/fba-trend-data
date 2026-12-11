import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink, Gift } from "lucide-react";

import FreeSampleForm from "@/components/FreeSampleForm";
import RankBars from "@/components/RankBars";
import Reveal from "@/components/Reveal";
import {
  TREND_CATEGORIES,
  categoryBySlug,
  formatWeek,
  getCategoryTrend,
} from "@/lib/trends";

const SITE_URL = "https://fba-trend-data.vercel.app";

// 毎週月曜に更新されるので6時間ごとに作り直す。
export const revalidate = 21600;

export function generateStaticParams() {
  return TREND_CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const cat = categoryBySlug(category);
  if (!cat) return {};

  const title = `${cat.name}の売れ筋ランキングTOP10｜Amazon仕入れリサーチ`;
  const description =
    `Amazon JPの${cat.name}カテゴリで、いま売れている商品TOP10を毎週更新。` +
    `順位・商品名・その週の価格・Amazonリンクつき。仕入れリサーチの出発点に。`;

  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/trends/${cat.slug}` },
    openGraph: { title, description, url: `${SITE_URL}/trends/${cat.slug}` },
  };
}

export default async function CategoryTrendPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const cat = categoryBySlug(category);
  if (!cat) notFound();

  const { weekLabel, items } = await getCategoryTrend(cat.name, 10);
  const week = formatWeek(weekLabel);
  const others = TREND_CATEGORIES.filter((c) => c.slug !== cat.slug);

  // 構造化データ。順位つきの一覧であることを検索エンジンに伝える。
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${cat.name} 売れ筋ランキングTOP10`,
    description: `Amazon JPの${cat.name}カテゴリの売れ筋TOP10（${week ?? "毎週更新"}）`,
    numberOfItems: items.length,
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    itemListElement: items.map((it) => ({
      "@type": "ListItem",
      position: it.rank,
      name: it.title,
      ...(it.url ? { url: it.url } : {}),
    })),
  };

  return (
    <div className="min-h-screen bg-[#0a0907] text-stone-200">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav className="fixed top-0 z-50 w-full border-b border-white/10 bg-stone-950/70 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Link href="/" className="flex min-h-[44px] items-center gap-2 text-[15px] font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-xs text-white">FB</span>
            FBAトレンドレーダー
          </Link>
          <Link
            href="#free-sample"
            className="inline-flex min-h-[44px] items-center rounded-full bg-amber-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            無料サンプル
          </Link>
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-5 pb-24 pt-28">
        <nav aria-label="パンくず" className="mb-6 flex items-center text-sm text-stone-400">
          <Link href="/" className="inline-flex min-h-[44px] items-center pr-1 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">ホーム</Link>
          <span className="mx-2 opacity-50">/</span>
          <span className="text-stone-300">{cat.name}</span>
        </nav>

        <header className="mb-10">
          <h1 className="mb-4 text-[1.9rem] font-bold leading-tight tracking-tight text-white sm:text-4xl">
            {cat.name}で<span className="text-amber-300">いま売れている商品</span>TOP10
          </h1>
          <p className="max-w-2xl leading-relaxed text-stone-300">
            Amazon JPの{cat.name}カテゴリの売れ筋ランキングから、上位10件をそのまま並べています。
            毎週月曜の朝に更新。順位・商品名・その週の価格・Amazonへのリンクつきで、
            仕入れ候補を絞る出発点として使えます。
          </p>
          {week && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 font-mono text-xs text-stone-300">
              データ: {week}
            </p>
          )}
        </header>

        <Reveal>
          <section className="mb-14 rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
            {items.length > 0 ? (
              <>
                <h2 className="mb-6 text-lg font-bold text-white">
                  {week}の{cat.name} TOP{items.length}
                </h2>
                <ol className="space-y-1">
                  {items.map((it) => (
                    <li
                      key={it.rank}
                      className="flex items-start gap-3 rounded-lg px-2.5 py-3 transition-colors hover:bg-amber-500/[0.07]"
                    >
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                          it.rank <= 3 ? "bg-amber-500 text-white" : "bg-white/10 text-stone-400"
                        }`}
                      >
                        {it.rank}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm leading-relaxed text-stone-100">{it.title}</span>
                        {it.url && (
                          <a
                            href={it.url}
                            target="_blank"
                            rel="nofollow noopener noreferrer"
                            className="mt-1 inline-flex min-h-[44px] items-center gap-1 text-xs text-amber-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                          >
                            Amazonで見る <ExternalLink size={11} aria-hidden />
                          </a>
                        )}
                      </span>
                      {it.price && (
                        <span className="shrink-0 pt-0.5 font-mono text-sm font-bold text-white">{it.price}</span>
                      )}
                    </li>
                  ))}
                </ol>
                <p className="mt-6 border-t border-white/10 pt-5 text-xs leading-relaxed text-stone-400">
                  出典: Amazon.co.jp の公開ベストセラーページ。価格は収集時点のもので、
                  実際の販売価格は変動します。購入前に必ずAmazon側でご確認ください。
                </p>
              </>
            ) : (
              <div className="py-6 text-center">
                <p className="mb-2 font-semibold text-white">今週のデータを準備中です</p>
                <p className="text-sm text-stone-400">
                  毎週月曜の朝に更新しています。無料サンプルに登録しておくと、
                  更新時にメールで受け取れます。
                </p>
              </div>
            )}
          </section>
        </Reveal>

        <Reveal>
          <section className="mb-14 grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <h2 className="mb-3 text-xl font-bold text-white md:text-2xl">
                ランキングを「毎週、手元に」
              </h2>
              <p className="leading-relaxed text-stone-300">
                このページは{cat.name}だけですが、配信しているレポートは5カテゴリ分を1枚のPDFにまとめています。
                カテゴリを巡回して順位と価格を書き写す手間が、月曜の朝に届く1通に置き換わります。
              </p>
            </div>
            <RankBars />
          </section>
        </Reveal>

        <Reveal>
          <section
            id="free-sample"
            className="scroll-mt-20 rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center md:p-10"
          >
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300">
              <Gift size={13} aria-hidden /> まずは無料で
            </div>
            <h2 className="mb-3 text-2xl font-bold text-white">実際のレポートを、1部お送りします</h2>
            <p className="mb-1 leading-relaxed text-stone-300">
              メールアドレスを入れるだけ。直近の週次レポートがそのまま届きます。
            </p>
            <p className="mb-8 text-sm text-stone-400">
              カード登録なし。届いたレポートを見てから、続けるかどうか決めてください。
            </p>
            <FreeSampleForm source={`trends_${cat.slug}`} />
          </section>
        </Reveal>

        <Reveal>
          <section className="mt-14">
            <h2 className="mb-4 text-sm font-semibold tracking-wide text-stone-400">ほかのカテゴリ</h2>
            <div className="flex flex-wrap gap-2.5">
              {others.map((c) => (
                <Link
                  key={c.slug}
                  href={`/trends/${c.slug}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-medium text-stone-200 transition-colors hover:border-amber-400/40 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                >
                  {c.name}
                  <ArrowRight size={13} className="opacity-50" aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        </Reveal>
      </main>
    </div>
  );
}

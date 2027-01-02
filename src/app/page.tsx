import { CheckCircle, TrendingUp, ShieldCheck, ArrowRight, Gift, Mail, FileText, Search, Minus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import Script from "next/script";
import FreeSampleForm from "@/components/FreeSampleForm";
import HeroEmailCapture from "@/components/HeroEmailCapture";
import NextDeliveryCountdown from "@/components/NextDeliveryCountdown";
import PlanPicker from "@/components/PlanPicker";
import StickyMobileCTA from "@/components/StickyMobileCTA";
import Reveal from "@/components/Reveal";
import RadarScope from "@/components/RadarScope";
import CountUp from "@/components/CountUp";
import RankBars from "@/components/RankBars";
import { getDeliveryStats } from "@/lib/deliveryStats";

// 配信実績（本数・連続週数）は毎週更新されるため、1時間ごとに再生成する
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "FBAトレンドレーダー｜Amazon FBA仕入れリサーチを週1回に減らすデータ配信",
  description:
    "毎週月曜7時、Amazon JP売れ筋TOP10×5カテゴリを価格・Amazonリンク付きPDFで自動配信。月額1,480円〜、無料サンプルはカード登録不要で今すぐ確認。",
};

// ヒーローに並べる事実。いずれも商品の仕様であり、実績値ではない。
// 利用者数・配信実績のような裏づけの取れない数字はここに置かない。
const HERO_FACTS = [
  { label: "カテゴリ", value: "5" },
  { label: "掲載順位", value: "TOP10" },
  { label: "配信", value: "月曜 7:00" },
  { label: "返金保証", value: "14日" },
] as const;

const PLANS = [
  {
    name: "スタンダード",
    price: "1,480",
    note: "5カテゴリ × TOP10（毎週50商品）",
    description: "週1回のリサーチで十分な方に",
    features: [
      "週次トレンドレポート（PDF形式）",
      "5カテゴリ × TOP10の商品データ",
      "各商品の現在価格・Amazonリンクつき",
      "毎週月曜 AM7:00 にメール配信",
      "過去4週ぶんのレポートをマイページで閲覧可",
      "14日以内なら理由なしで全額返金",
    ],
    cta: "スタンダードで始める",
    href: "/checkout?plan=standard",
    highlight: true,
  },
  {
    name: "プロ",
    price: "2,480",
    note: "20カテゴリに拡張 ＋ Excel・価格アラート",
    description: "本腰を入れて仕入れデータを使い倒したい方に",
    features: [
      "スタンダードの内容すべて",
      "20カテゴリに拡張したデータ",
      "競合出品者の価格変動アラート",
      "急に順位が上がった新規商品の通知",
      "Excelファイル（.xlsx）でのダウンロード",
      "過去3ヶ月ぶんのアーカイブ",
      "14日以内なら理由なしで全額返金",
    ],
    cta: "プロで始める",
    href: "/checkout?plan=pro",
    highlight: false,
  },
];

// ── サンプル/スタンダード/プロの比較表 ──
// 手本: Spotifyの「Free vs Premium」比較表。無料のままだと何を逃すかを
// 行ごとに並べて見せることで、アップグレードの判断材料を一覧化する（loss framing）。
// 誇張のリスクを避けるため、全行とも実際の提供内容のみを記載する。
const COMPARISON_ROWS = [
  { label: "料金", free: "¥0", standard: "¥1,480/月", pro: "¥2,480/月" },
  { label: "配信頻度", free: "お試しに1通のみ", standard: "毎週月曜 自動配信", pro: "毎週月曜 自動配信" },
  { label: "カテゴリ数", free: "1カテゴリ", standard: "5カテゴリ", pro: "20カテゴリ" },
  { label: "価格・Amazonリンク", free: true, standard: true, pro: true },
  { label: "過去レポートの閲覧", free: false, standard: "過去4週分", pro: "過去3ヶ月分" },
  { label: "価格変動アラート", free: false, standard: false, pro: true },
  { label: "Excelダウンロード(.xlsx)", free: false, standard: false, pro: true },
  { label: "14日間全額返金保証", free: "—", standard: true, pro: true },
] as const;

function ComparisonCell({ value }: { value: string | boolean }) {
  if (value === true) {
    return <CheckCircle size={17} className="mx-auto text-amber-400" />;
  }
  if (value === false) {
    return <Minus size={15} className="mx-auto text-stone-600" />;
  }
  return <span className="text-stone-300">{value}</span>;
}

const FAQS = [
  {
    q: "具体的にどんなデータが入っていますか？",
    a: "ペット用品・アウトドア・キッチン・ビューティー・ベビーの5カテゴリについて、Amazon JPのベストセラーTOP10をランキング順に並べたPDFです。商品名・現在価格・AmazonへのリンクURLが載っています。見た目はシンプルですが、仕入れリサーチの起点としてそのまま使えるように作っています。",
  },
  {
    q: "毎週いつ届きますか？",
    a: "月曜の朝7時を目安に、登録したメールアドレスへ送っています。データは日曜夜〜月曜早朝に収集しているので、週明けの仕入れ判断にそのまま使っていただけます。",
  },
  {
    q: "無料サンプルはどういう仕組みですか？",
    a: "メールアドレスを入力するだけで、直近の週次レポートを1部お送りします。カード登録は不要です。「どんな内容か確認してから検討したい」という方向けです。",
  },
  {
    q: "合わなかったらすぐ解約できますか？",
    a: "できます。マイページから手続きができて、次の月から請求は止まります。解約金や手数料はありません。",
  },
  {
    q: "14日返金保証というのは？",
    a: "有料プランに登録してから14日以内であれば、理由に関わらず全額返金します。「思っていたのと違った」でも構いません。",
  },
  {
    q: "データはどこから取っているんですか？",
    a: "Amazon JPの公式ベストセラーページ（誰でも見られる公開情報）から毎週自動で収集しています。特別なAPIは使っていないので、Amazonの表示と大きくずれることはありません。",
  },
  {
    q: "スマホで見られますか？",
    a: "PDFなのでスマホでも普通に開けます。マイページもスマホから使えます。",
  },
  {
    q: "プロプランとの違いは何ですか？",
    a: "スタンダードは5カテゴリ、プロは20カテゴリに増えます。加えて、Excelファイルでのダウンロードと、競合出品者の価格変動アラートがつきます。副業でやっている方にはスタンダードで十分なことが多いです。",
  },
];

const SITE_URL = "https://fba-trend-data.vercel.app";

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "FBAトレンドレーダー",
      description: "Amazon FBA出品者向け週次トレンドデータ配信サービス",
      inLanguage: "ja",
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "FBAトレンドレーダー",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/opengraph-image` },
      description: "Amazon FBA出品者・個人せどらー向けに、ペット用品・アウトドア・キッチン・ビューティー・ベビーの5カテゴリ（プロプランは20カテゴリ）の売れ筋TOP10を毎週月曜AM7:00に自動配信するデータサービスです。月額1,480円〜、14日間全額返金保証つき。",
      areaServed: "JP",
      audience: {
        "@type": "Audience",
        audienceType: "Amazon FBA出品者・個人せどらー・物販副業をしている人",
      },
      knowsAbout: ["Amazon FBA", "せどり", "Amazon物販", "商品リサーチ", "FBA仕入れ", "Amazonベストセラー"],
      makesOffer: [
        { "@id": `${SITE_URL}/#offer-standard` },
        { "@id": `${SITE_URL}/#offer-pro` },
      ],
    },
    {
      "@type": "Service",
      "@id": `${SITE_URL}/#service`,
      name: "FBAトレンドレーダー 週次トレンドレポート",
      provider: { "@id": `${SITE_URL}/#organization` },
      serviceType: "Amazon FBA仕入れリサーチ用データ配信サービス",
      audience: {
        "@type": "Audience",
        audienceType: "Amazon FBA出品者・個人せどらー・物販副業をしている人",
      },
      description: "Amazon Japanの公開ベストセラーページから毎週自動収集したトレンドデータを、ペット用品・アウトドア・キッチン・ビューティー・ベビーの5カテゴリTOP10（商品名・現在価格・Amazonリンク付き）としてPDFレポートで毎週月曜AM7:00に配信します。仕入れリサーチにかかる時間を短縮する目的で作られています。",
      offers: [
        {
          "@type": "Offer",
          "@id": `${SITE_URL}/#offer-standard`,
          name: "スタンダードプラン",
          price: "1480",
          priceCurrency: "JPY",
          priceSpecification: { "@type": "RecurringCharges", billingPeriod: "P1M" },
          description: "全5カテゴリTOP10・商品名/価格/Amazonリンク付きPDFレポート・毎週月曜AM7:00配信・過去4週ぶんのアーカイブ閲覧・14日間全額返金保証・カード登録不要の無料サンプルあり",
          eligibleCustomerType: "週1回のリサーチで十分な個人FBA出品者・副業せどらー",
        },
        {
          "@type": "Offer",
          "@id": `${SITE_URL}/#offer-pro`,
          name: "プロプラン",
          price: "2480",
          priceCurrency: "JPY",
          priceSpecification: { "@type": "RecurringCharges", billingPeriod: "P1M" },
          description: "スタンダードの内容に加え全20カテゴリに拡張・Excel（.xlsx）ダウンロード・競合出品者の価格変動アラート・新規急上昇商品の通知・過去3ヶ月ぶんのアーカイブ・14日間全額返金保証",
          eligibleCustomerType: "仕入れデータを本格的に使い倒したい専業・本業級のFBA出品者",
        },
      ],
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "FBAトレンドレーダー プランご案内",
        itemListElement: [
          { "@id": `${SITE_URL}/#offer-standard` },
          { "@id": `${SITE_URL}/#offer-pro` },
        ],
      },
    },
    {
      "@type": "HowTo",
      name: "FBAトレンドレーダーの使い方",
      description: "Amazon FBA仕入れリサーチをFBAトレンドレーダーで効率化する方法",
      step: [
        { "@type": "HowToStep", position: 1, name: "無料サンプルを受け取る", text: "メールアドレスを入力して最新レポートを無料で受け取り、データの品質を確認します。" },
        { "@type": "HowToStep", position: 2, name: "プランを選択する", text: "スタンダード（月額1,480円）またはプロ（月額2,480円）プランを選択します。" },
        { "@type": "HowToStep", position: 3, name: "毎週月曜に受信する", text: "毎週月曜AM7:00に最新のトレンドレポートPDFがメールで届きます。" },
        { "@type": "HowToStep", position: 4, name: "仕入れ判断に活用する", text: "今週急上昇中のカテゴリ・商品データをもとに仕入れリサーチを効率化します。" },
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQS.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: { "@type": "Answer", text: faq.a },
      })),
    },
  ],
};

// ── 実物レポートのプレビュー（信頼感の核） ──────────────
const PREVIEW_ROWS = [
  { rank: 1, name: "ペット用 自動給水器 2.5L 静音", price: "¥3,480", up: true },
  { rank: 2, name: "猫砂 ニオイをとる砂 5.5L × 4袋", price: "¥1,980", up: false },
  { rank: 3, name: "犬用 歯みがきガム 大容量 100本", price: "¥1,280", up: true },
  { rank: 4, name: "ペットカメラ 見守り 首振り対応", price: "¥4,980", up: false },
  { rank: 5, name: "おくだけ吸着 撥水タイルマット", price: "¥2,680", up: false },
];

function ReportPreview() {
  return (
    <div className="relative">
      {/* 背景の重なり演出 */}
      <div className="absolute -inset-3 bg-amber-500/20 rounded-[28px] rotate-2 hidden sm:block" aria-hidden />
      <div className="relative bg-[#12100d] rounded-2xl border border-white/10 shadow-2xl shadow-black/60 overflow-hidden">
        {/* ウィンドウバー */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10 bg-white/[0.04]">
          <span className="w-3 h-3 rounded-full bg-white/25" />
          <span className="w-3 h-3 rounded-full bg-white/25" />
          <span className="w-3 h-3 rounded-full bg-white/25" />
          <div className="flex items-center gap-1.5 ml-3 text-xs text-stone-400">
            <FileText size={12} /> weekly_report_2026-W27.pdf
          </div>
        </div>

        {/* レポート本体 */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between mb-1">
            <div className="text-[11px] font-semibold tracking-wide text-amber-400 uppercase">Weekly Report</div>
            <div className="text-[11px] text-stone-400">2026年 第27週</div>
          </div>
          <div className="flex items-baseline gap-2 mb-4">
            <h3 className="text-lg font-bold text-white">ペット用品</h3>
            <span className="text-xs text-stone-400">ベストセラー TOP5（全10位まで収録）</span>
          </div>

          <div className="space-y-1.5">
            {PREVIEW_ROWS.map((r) => (
              <div key={r.rank} className="flex items-center gap-3 py-2 px-2.5 rounded-lg hover:bg-amber-500/10">
                <span className={`shrink-0 w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center ${
                  r.rank === 1 ? "bg-amber-500 text-white" : "bg-white/10 text-stone-400"
                }`}>{r.rank}</span>
                <span className="flex-1 text-sm text-stone-200 truncate">{r.name}</span>
                {r.up && (
                  <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-400 bg-emerald-50 px-1.5 py-0.5 rounded">
                    <TrendingUp size={10} /> 上昇
                  </span>
                )}
                <span className="shrink-0 text-sm font-semibold text-white tabular-nums">{r.price}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-stone-400">
            <span>ペット・アウトドア・キッチン・ビューティー・ベビー</span>
            <span className="text-amber-400 font-medium">Amazonリンク付き →</span>
          </div>
        </div>
      </div>

      {/* 届いたメール風のフローティングチップ */}
      <div className="hidden md:flex absolute -bottom-5 -left-6 items-center gap-2.5 bg-white/[0.04] rounded-xl border border-white/10 shadow-lg shadow-black/50 px-4 py-3">
        <span className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center">
          <Mail size={16} className="text-amber-400" />
        </span>
        <div className="leading-tight">
          <div className="text-xs font-semibold text-stone-100">毎週月曜 7:00 に到着</div>
          <div className="text-[11px] text-stone-400">開くだけで今週の売れ筋がわかる</div>
        </div>
      </div>
    </div>
  );
}

// slug は公開カテゴリページ（/trends/<slug>）に対応。src/lib/trends.ts と揃える。
const CATEGORIES = [
  { name: "ペット用品", slug: "pet", img: "/images/cat-pet.webp", alt: "犬用のリードとおもちゃ" },
  { name: "アウトドア", slug: "outdoor", img: "/images/cat-outdoor.webp", alt: "キャンバス地のバックパックと水筒" },
  { name: "キッチン", slug: "kitchen", img: "/images/cat-kitchen.webp", alt: "木製のキッチンツールとリネンクロス" },
  { name: "ビューティー", slug: "beauty", img: "/images/cat-beauty.webp", alt: "スキンケア用のボトル" },
  { name: "ベビー", slug: "baby", img: "/images/cat-baby.webp", alt: "ベビー用のブランケットと木のおもちゃ" },
];

export default async function HomePage() {
  const deliveryStats = await getDeliveryStats();

  return (
    <div className="min-h-screen bg-[#0a0907] text-stone-200 antialiased">
      <Script id="json-ld" type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── ナビ ── */}
      <nav className="fixed top-0 w-full bg-stone-950/70 backdrop-blur-md border-b border-white/10 z-50">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <span className="flex items-center gap-2 font-bold text-[15px] text-white">
            <span className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center text-xs">FB</span>
            FBAトレンドレーダー
          </span>
          <div className="flex items-center gap-5">
            <a href="#pricing" className="hidden sm:inline-flex min-h-[44px] items-center px-1 text-sm text-stone-300 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">料金</a>
            <a href="#faq" className="hidden sm:inline-flex min-h-[44px] items-center px-1 text-sm text-stone-300 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">よくある質問</a>
            <Link href="#free-sample"
              className="inline-flex min-h-[44px] items-center rounded-full bg-amber-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
              無料サンプルを受け取る（カード不要）
            </Link>
          </div>
        </div>
      </nav>

      {/* ── ヒーロー（レーダー） ──
          サービス名どおり、回転するレーダーが商品を拾う世界観。
          isolate: 背景のレーダーと文字を section 内で重ねるための独立スタッキング文脈。
          操作は HeroEmailCapture の1つだけ（同じフォームへ飛ぶリンクは置かない）。 */}
      <section className="relative isolate flex min-h-[94svh] items-center overflow-hidden bg-[#0a0907]">
        {/* レーダー本体。モバイルは背面に薄く敷き、lg以上は右側に円が収まる形で置く。
            円が切れると「装置」に見えないので、画面内に全体を入れる。 */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center
                     opacity-40 lg:left-1/2 lg:justify-end lg:pr-[3vw] lg:opacity-100"
          aria-hidden
        >
          <RadarScope className="aspect-square w-[118vw] max-w-none lg:h-[min(76vh,660px)] lg:w-[min(76vh,660px)]" />
        </div>

        {/* 文字側だけ暗く落として可読性を確保。
            右（レーダー側）は透かして光を残す。 */}
        <div
          className="pointer-events-none absolute inset-0
                     bg-[radial-gradient(95%_110%_at_0%_50%,rgba(10,9,7,0.97)_25%,rgba(10,9,7,0.72)_48%,rgba(10,9,7,0)_78%)]"
          aria-hidden
        />
        {/* 下端を背景色に溶かして次セクションへつなぐ */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-[#0a0907]" aria-hidden />

        <div className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-20 pt-28 sm:pt-32">
          <div className="max-w-2xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3.5 py-1.5 text-xs font-semibold text-amber-200 backdrop-blur-sm">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              副業FBA・せどり向け｜毎週月曜 AM7:00 自動配信
            </div>

            <h1
              className="mb-6 text-[2.1rem] font-bold leading-[1.14] tracking-tight text-white sm:text-[3rem] lg:text-[3.6rem]"
              data-speakable
            >
              売れている商品を、
              <br />
              <span className="sm:whitespace-nowrap">
                <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-amber-300 bg-clip-text text-transparent">
                  毎週月曜に捕捉
                </span>
                <span className="inline-block">する。</span>
              </span>
            </h1>

            <p className="mb-9 max-w-xl text-base leading-relaxed text-stone-300 sm:text-lg" data-speakable>
              Amazon JPの売れ筋ランキングTOP10を5カテゴリ分、価格とリンクつきで自動収集。
              リサーチに溶けていた時間が、コーヒーを淹れる間に終わります。
            </p>

            <NextDeliveryCountdown />

            <div className="mb-4">
              <HeroEmailCapture />
            </div>
            <p className="mb-9 text-sm text-stone-400">30秒で届きます。カード登録は不要です。届いたその場で、今週の仕入れ判断にそのまま使えます。</p>

            {/* 事実だけを並べる。実績や利用者数のような裏づけのない数字は書かない */}
            <dl className="flex flex-wrap gap-x-10 gap-y-5 border-t border-white/10 pt-7">
              {HERO_FACTS.map((f) => (
                <div key={f.label}>
                  <dt className="mb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
                    {f.label}
                  </dt>
                  <dd className="font-mono text-xl font-bold tracking-tight text-amber-300 sm:text-2xl">
                    {f.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── 届くレポートの実物 ── */}
      <section className="py-20 md:py-24 px-5">
        <Reveal>
        {/* [&>*]:min-w-0 — grid の子は min-width:auto で内容幅まで膨らみ truncate が効かないため */}
        <div className="max-w-5xl mx-auto grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] gap-12 lg:gap-14 items-center [&>*]:min-w-0">
          <div>
            <div className="text-sm font-semibold text-amber-400 mb-3">実際に届くもの</div>
            <h2 className="text-2xl md:text-3xl font-bold mb-4 text-white leading-snug">
              月曜の朝、これが1通<br className="hidden sm:block" />届きます。
            </h2>
            <p className="text-stone-300 leading-relaxed mb-6">
              5カテゴリのベストセラーTOP10を、商品名・その週の価格・Amazonへのリンクつきで
              1枚のPDFにまとめています。開いてすぐ、仕入れ判断に使える形にしてあります。
            </p>
            <a href="#free-sample"
              className="inline-flex min-h-[44px] items-center gap-2 text-amber-400 font-semibold hover:underline
                         focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">
              <Gift size={16} /> 無料サンプルで中身を確認する
            </a>
          </div>
          <ReportPreview />
        </div>
        </Reveal>
      </section>

      {/* ── スキャンの中身（順位の見え方）──
          ヒーローの事実行と数字が重複していたバンドを置き換えた。
          棒は「ランキングの見え方」を示す図解で、実測値ではない。 */}
      <section className="px-5">
        <Reveal>
          <div className="mx-auto max-w-5xl rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-10 md:px-10 md:py-12">
            <div className="grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
              <div>
                <div className="mb-3 text-sm font-semibold text-amber-400">スキャンの中身</div>
                <h2 className="mb-4 text-2xl font-bold leading-snug text-white md:text-3xl">
                  1カテゴリにつき、<br className="hidden sm:block" />
                  上位10件まで。
                </h2>
                <p className="leading-relaxed text-stone-300">
                  順位・商品名・その週の価格・Amazonへのリンク。
                  仕入れ判断に必要な並びだけを、毎週同じ形で受け取れます。
                </p>
              </div>
              <RankBars />
            </div>

            <dl className="mt-10 grid grid-cols-2 gap-8 border-t border-white/10 pt-8 md:grid-cols-4">
              {/* カウントアップは「数量」だけに使う。TOP10 や 月曜7:00 を
                  0から数えると途中が「TOP0」「0:00」になり、壊れて見える。 */}
              {[
                { to: 5, suffix: "", label: "分析カテゴリ", sub: "プロプランは20" },
                { text: "TOP10", label: "毎週の掲載順位", sub: "価格・リンク付き" },
                { text: "月曜 7:00", label: "自動でメール配信", sub: "受け取るだけ" },
                { to: 14, suffix: "日", label: "全額返金保証", sub: "理由は問いません" },
              ].map((item) => (
                <div key={item.label}>
                  <dd className="font-mono text-2xl font-bold tracking-tight text-amber-300 md:text-3xl">
                    {item.text ?? <CountUp to={item.to!} suffix={item.suffix} />}
                  </dd>
                  <dt className="mt-1.5 text-sm font-medium text-white">{item.label}</dt>
                  <p className="mt-0.5 text-[11px] text-stone-400">{item.sub}</p>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>
      </section>

      {/* ── 課題 ── */}
      <section className="py-20 md:py-28 px-5">
        <Reveal>
        <div className="max-w-3xl mx-auto text-center">
          <div className="text-sm font-semibold text-amber-400 mb-3">なぜ、このサービスなのか</div>
          <h2 className="text-2xl md:text-3xl font-bold mb-6 text-white leading-snug">
            仕入れの成否は、<br className="sm:hidden" />リサーチにかける時間で決まる。<br />
            でも、その時間がいちばん足りない。
          </h2>
          <p className="text-stone-300 leading-relaxed max-w-2xl mx-auto">
            ランキングを開いて、価格を調べて、ライバルの数を数えて——
            カテゴリを1つ見るだけで30分。5カテゴリなら、それだけで週の半日が消えます。
            <br className="hidden sm:block" />
            FBAトレンドレーダーは、この一連の作業を「月曜の朝に届く1通のメール」に置き換えます。
          </p>
        </div>

        {/* 生活イメージ */}
        <div className="max-w-4xl mx-auto mt-12">
          <figure className="relative rounded-3xl overflow-hidden border border-white/10">
            <Image
              src="/images/hero-lifestyle.webp"
              alt="月曜の朝、届いたレポートをスマートフォンで確認している様子"
              width={1200}
              height={654}
              className="w-full h-auto"
              sizes="(max-width: 768px) 100vw, 896px"
            />
            <figcaption className="absolute bottom-3 right-3 bg-white/[0.04]/60 text-white text-[10px] px-2.5 py-1 rounded-full backdrop-blur-sm">
              イメージ写真
            </figcaption>
          </figure>
          <p className="text-center text-stone-400 text-sm mt-4">
            届いたメールを開くだけ。リサーチにあてていた時間が、そのまま空きます。
          </p>
        </div>

        {/* Before / After */}
        <div className="max-w-4xl mx-auto mt-14 grid md:grid-cols-2 gap-5">
          <div className="bg-white/[0.04] rounded-2xl border border-white/10 p-7">
            <div className="text-xs font-semibold text-stone-400 uppercase tracking-wide mb-4">これまで</div>
            <ul className="space-y-3.5">
              {[
                "5カテゴリを毎週、手作業で見て回る",
                "気になる商品を見つけるたび価格を調べ直す",
                "どのカテゴリが伸びているか、見比べる基準がない",
              ].map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-stone-300">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-white/25 shrink-0" />
                  <span className="line-through decoration-stone-500">{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-amber-500/10 rounded-2xl border border-amber-500/35 p-7">
            <div className="text-xs font-semibold text-amber-400 uppercase tracking-wide mb-4">これから</div>
            <ul className="space-y-3.5">
              {[
                "月曜の朝、メールを開くだけで5カテゴリが揃う",
                "価格とAmazonリンクが最初から付いている",
                "5カテゴリの順位が1枚に並び、伸びが一目でわかる",
              ].map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-stone-100 font-medium">
                  <CheckCircle size={16} className="text-amber-500 mt-0.5 shrink-0" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── 使い方 3ステップ ──
          手本: Duolingo のレッスンパス。「今どこにいて、次に何を押すか」を
          色の塗りだけで示す。今は必ずStep01が未着手なので、そこだけ塗って
          "ここから始める" を迷わせない。線は md 以上でだけ繋ぐ（3列グリッド前提）。 */}
      <section className="py-20 md:py-24 px-5 bg-white/[0.03] border-y border-white/10">
        <Reveal>
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-3">始め方は、かんたん3ステップ</h2>
            <p className="text-stone-400">登録から最初のレポートまで、待ち時間はありません。</p>
          </div>
          <div className="relative grid md:grid-cols-3 gap-8">
            {/* ステップ間をつなぐ線。アイコンの中心（左端から55px）の高さに引く */}
            <div className="hidden md:block absolute left-[calc(16.666%+2px)] right-[calc(16.666%+2px)] top-[22px] h-px bg-gradient-to-r from-amber-500/60 via-white/10 to-white/10" aria-hidden />
            {[
              { icon: <Gift size={22} />, step: "01", title: "無料サンプルを受け取る", desc: "メールアドレスだけで、直近のレポートを1部お届け。カード登録は不要です。", href: "#free-sample", active: true },
              { icon: <Search size={22} className="text-amber-500" />, step: "02", title: "中身を見て決める", desc: "データの粒度と使い勝手を確認してから、続けるかどうか判断してください。" },
              { icon: <Mail size={22} className="text-amber-500" />, step: "03", title: "毎週月曜に受け取る", desc: "以降は自動配信。届いたメールを開くだけで、その週のリサーチが完了します。" },
            ].map((s) => {
              const Wrapper = s.href ? "a" : "div";
              return (
                <Wrapper key={s.step} href={s.href} className="relative block group">
                  <div className="flex items-center gap-3 mb-4">
                    <span className={`relative shrink-0 w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                      s.active
                        ? "bg-amber-500 border border-amber-400 text-white shadow-lg shadow-amber-500/30"
                        : "bg-amber-500/10 border border-amber-500/25 text-amber-500"
                    }`}>
                      {s.icon}
                      {s.active && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-3 w-3">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75 motion-reduce:hidden" />
                          <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-400 border-2 border-[#0f0d0a]" />
                        </span>
                      )}
                    </span>
                    <span className={`text-3xl font-bold ${s.active ? "text-white" : "text-stone-200"}`}>{s.step}</span>
                  </div>
                  <h3 className={`font-semibold mb-2 ${s.active ? "text-white underline decoration-amber-500/50 decoration-2 underline-offset-4 group-hover:decoration-amber-400" : "text-white"}`}>
                    {s.title}{s.active && <span className="ml-2 text-xs font-semibold text-amber-400">← ここから</span>}
                  </h3>
                  <p className="text-sm text-stone-400 leading-relaxed">{s.desc}</p>
                </Wrapper>
              );
            })}
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── 無料サンプル ── */}
      <section id="free-sample" className="scroll-mt-20 py-20 md:py-24 px-5">
        <Reveal>
        <div className="max-w-2xl mx-auto text-center bg-white/[0.04] rounded-3xl border border-white/10 shadow-sm p-8 md:p-12">
          <div className="inline-flex items-center gap-2 bg-amber-500/10 text-amber-300 text-xs font-semibold px-3 py-1.5 rounded-full mb-5">
            <Gift size={13} /> まずは無料で
          </div>
          <h2 className="text-2xl md:text-3xl font-bold mb-3 text-white">
            実際のレポートを、1部お送りします
          </h2>
          <p className="text-stone-300 mb-1 leading-relaxed">
            メールアドレスを入れるだけ。今週分の実物レポートが、このあと30秒で届きます。
          </p>
          <p className="text-stone-400 text-sm mb-8">カード登録なし。届いたレポートを見てから、続けるかどうかゆっくり決めてください。期限が来て自動的に有料プランへ切り替わることもありません。</p>
          <FreeSampleForm />
        </div>
        </Reveal>
      </section>

      {/* ── レポート内容 ── */}
      <section className="py-20 md:py-24 px-5 bg-white/[0.03] border-y border-white/10">
        <Reveal>
        <div className="max-w-5xl mx-auto">
          <div className="max-w-2xl mb-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-3 text-white">1通に、必要なものだけを。</h2>
            <p className="text-stone-400">毎週月曜 AM7:00、PDFで届きます。開いてすぐ仕入れ判断に使える構成です。</p>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                icon: <TrendingUp size={22} className="text-amber-500" />,
                title: "カテゴリ別 TOP10",
                desc: "ペット用品・アウトドア・キッチン・ビューティー・ベビー。各カテゴリで上位10商品の順位と商品名が並びます。",
              },
              {
                icon: <FileText size={22} className="text-amber-500" />,
                title: "その週の価格データ",
                desc: "各商品の収集時点での価格を掲載。仕入れ値との比較や利益計算にそのまま使えます。",
              },
              {
                icon: <ArrowRight size={22} className="text-amber-500" />,
                title: "Amazonへの直リンク",
                desc: "商品名からワンタップでAmazonの商品ページへ。詳細の確認がスムーズに進みます。",
              },
            ].map((feat) => (
              <div key={feat.title} className="bg-white/[0.03] rounded-2xl p-7 border border-white/10 hover:border-amber-500/35 transition-colors">
                <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center mb-4">{feat.icon}</div>
                <h3 className="font-semibold text-base mb-2 text-white">{feat.title}</h3>
                <p className="text-stone-400 text-sm leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>

          {/* 対象カテゴリ */}
          <div className="mt-14">
            <div className="flex items-baseline justify-between mb-5 flex-wrap gap-2">
              <h3 className="font-semibold text-white">毎週お届けする5カテゴリ</h3>
              <span className="text-xs text-stone-400">カテゴリ名を押すと今週のTOP10が見られます</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {CATEGORIES.map((c) => (
                <Link
                  key={c.name}
                  href={`/trends/${c.slug}`}
                  className="group relative block overflow-hidden rounded-2xl border border-white/10 transition-colors hover:border-amber-400/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                >
                  <Image
                    src={c.img}
                    alt={c.alt}
                    width={600}
                    height={600}
                    className="w-full h-auto aspect-square object-cover transition-transform duration-500 group-hover:scale-105"
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 200px"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-900/85 to-transparent pt-8 pb-3 px-3">
                    <span className="text-white text-sm font-semibold">{c.name}</span>
                    <span className="mt-0.5 block text-[11px] text-amber-300">今週のTOP10を見る</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── 料金 ── */}
      <section id="pricing" className="scroll-mt-20 py-20 md:py-28 px-5">
        <Reveal>
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-3 text-white">シンプルな2つのプラン</h2>
            <p className="text-stone-400">迷ったら、まずスタンダードを。1日あたり約50円で、どちらも14日間の返金保証つき、解約はいつでも1クリックです。</p>
          </div>
          <PlanPicker plans={PLANS} />
          <p className="text-center text-stone-400 text-sm mt-8">
            決めきれないときは →{" "}
            <a href="#free-sample"
              className="inline-flex min-h-[44px] items-center text-amber-400 font-semibold hover:underline
                         focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">
              無料サンプルで中身を確認する
            </a>
          </p>

          {/* サンプル/スタンダード/プロの比較表（Spotifyの Free vs Premium 型） */}
          <div className="mt-16">
            <h3 className="text-center font-semibold text-white mb-1.5">無料サンプルのままだと、何が変わる？</h3>
            <p className="text-center text-stone-400 text-sm mb-7">3つを並べると、迷いどころがはっきりします。</p>
            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full min-w-[520px] border-collapse text-sm">
                <thead>
                  <tr className="bg-white/[0.04]">
                    <th scope="col" className="text-left font-medium text-stone-400 px-5 py-4 w-[34%]"> </th>
                    <th scope="col" className="text-center font-semibold text-stone-300 px-3 py-4">無料サンプル</th>
                    <th scope="col" className="text-center font-semibold text-white px-3 py-4 bg-amber-500/10">スタンダード</th>
                    <th scope="col" className="text-center font-semibold text-stone-300 px-3 py-4">プロ</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row, i) => (
                    <tr key={row.label} className={i % 2 === 1 ? "bg-white/[0.02]" : undefined}>
                      <th scope="row" className="text-left font-normal text-stone-300 px-5 py-3.5 border-t border-white/10">{row.label}</th>
                      <td className="text-center px-3 py-3.5 border-t border-white/10"><ComparisonCell value={row.free} /></td>
                      <td className="text-center px-3 py-3.5 border-t border-white/10 bg-amber-500/[0.06]"><ComparisonCell value={row.standard} /></td>
                      <td className="text-center px-3 py-3.5 border-t border-white/10"><ComparisonCell value={row.pro} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── 配信実績・データの出どころ（事実のみ） ── */}
      <section className="py-20 md:py-24 px-5 bg-white/[0.03] border-y border-white/10">
        <Reveal>
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-3 text-white">配信実績と、データの出どころ</h2>
            <p className="text-stone-400">誇張のない、確認できる事実だけを掲載しています。</p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
            {[
              {
                num: `${deliveryStats.totalReports}本`,
                label: "これまでの配信レポート",
                sub: deliveryStats.firstDeliveryLabel ? `${deliveryStats.firstDeliveryLabel}〜現在` : "配信実績を集計中",
              },
              {
                num: `${deliveryStats.consecutiveWeeks}週`,
                label: "連続配信",
                sub: "配信の抜けはありません",
              },
              {
                num: deliveryStats.lastDeliveryLabel || "集計中",
                label: "直近の配信",
                sub: "稼働中・配信は止まっていません",
                live: true,
              },
              { num: "月曜 7:00", label: "自動配信", sub: "収集から送信まで全自動" },
            ].map((s) => (
              <div key={s.label} className="bg-white/[0.03] border border-white/10 rounded-2xl p-6">
                <div className="text-2xl font-bold text-white tracking-tight">{s.num}</div>
                <div className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-stone-200">
                  {s.live && (
                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    </span>
                  )}
                  {s.label}
                </div>
                <div className="text-xs text-stone-400 mt-1">{s.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-7">
              <div className="flex items-center gap-2.5 mb-3">
                <Search size={18} className="text-amber-500" />
                <h3 className="font-semibold text-white">データはどこから取っているか</h3>
              </div>
              <p className="text-stone-300 text-sm leading-relaxed">
                Amazon JPが一般公開しているベストセラーページから、毎週自動で収集しています。
                独自の推定値や予測は使っていないため、Amazonの表示と大きくずれることはありません。
                出どころが確認できるデータだけを載せています。
              </p>
            </div>
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-7">
              <div className="flex items-center gap-2.5 mb-3">
                <ShieldCheck size={18} className="text-amber-500" />
                <h3 className="font-semibold text-white">お客様の声の代わりに、事実をお伝えします</h3>
              </div>
              <p className="text-stone-300 text-sm leading-relaxed">
                サービスを始めて日が浅く、掲載できる利用者の声がまだありません。
                実在しない感想を載せることはしないので、ご利用の方から許諾をいただけ次第、
                実際の声だけを掲載します。それまでは、無料サンプルで中身をご自身で確かめてください。
              </p>
            </div>
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── 返金保証 ── */}
      <section className="py-16 px-5">
        <Reveal>
        <div className="max-w-3xl mx-auto bg-amber-500/10 border border-amber-500/35 rounded-3xl p-8 md:p-10 flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
          <span className="shrink-0 w-16 h-16 rounded-2xl bg-white/[0.04] border border-amber-500/35 flex items-center justify-center">
            <ShieldCheck size={30} className="text-amber-500" />
          </span>
          <div>
            <h2 className="text-xl font-bold text-white mb-2">14日間、まるごと返金保証</h2>
            <p className="text-stone-300 text-sm leading-relaxed">
              有料プランに進んだあとでも、14日以内なら理由を問わず全額返金します。
              「思っていたのと違った」で構いません。合うかどうかを、リスクなしで確かめてください。
            </p>
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── FAQ ── */}
      <section id="faq" className="scroll-mt-20 py-20 md:py-24 px-5 bg-white/[0.03] border-t border-white/10">
        <Reveal>
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold mb-10 text-white text-center">よくある質問</h2>
          <div className="space-y-3">
            {FAQS.map((faq) => (
              <details key={faq.q} open={faq.q === FAQS[0].q} className="group bg-white/[0.03] rounded-2xl border border-white/10 p-6 [&_summary]:list-none">
                <summary className="flex items-center justify-between gap-4 cursor-pointer font-semibold text-white leading-snug">
                  {faq.q}
                  <span className="shrink-0 w-6 h-6 rounded-full bg-white/[0.04] border border-white/10 flex items-center justify-center text-stone-400 group-open:rotate-45 transition-transform">＋</span>
                </summary>
                <div className="text-stone-300 text-sm leading-relaxed mt-4">{faq.a}</div>
              </details>
            ))}
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── 最終CTA ── */}
      <section className="px-5 pb-24 pt-4">
        <Reveal>
        {/* overflow-hidden だけでは装飾グローが横スクロールを生むため max-w も併用 */}
        <div className="max-w-4xl mx-auto bg-white/[0.04] rounded-3xl px-6 py-14 md:py-20 text-center relative overflow-hidden isolate">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[500px] h-[300px] bg-amber-500/20 blur-3xl -z-10" aria-hidden />
          <div className="relative">
            <h2 className="text-2xl md:text-4xl font-bold mb-4 text-white leading-tight">
              今週のリサーチ、<br className="sm:hidden" />もう自分でやらなくていい。
            </h2>
            <p className="text-stone-300 mb-9 leading-relaxed max-w-xl mx-auto">
              まずは無料サンプルで中身を確認してください。
              続けると決めたあとも、14日以内なら全額返金します。
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a href="#free-sample"
                className="inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-white font-bold text-base px-8 py-4 rounded-full transition-colors">
                <Gift size={18} /> 無料サンプルを受け取る
              </a>
              <a href="#pricing"
                className="inline-flex items-center justify-center gap-2 bg-white/[0.04]/10 hover:bg-white/[0.04]/10 border border-white/20 text-white font-semibold text-base px-8 py-4 rounded-full transition-colors">
                料金プランを見る <ArrowRight size={16} />
              </a>
            </div>
            <p className="text-stone-400 text-xs mt-6">カード登録なしで無料サンプル ／ 解約はいつでも1クリック</p>
          </div>
        </div>
        </Reveal>
      </section>

      {/* ── フッター ── */}
      <footer className="py-10 px-5 border-t border-white/10">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="flex items-center gap-2 font-bold text-sm text-white">
            <span className="w-6 h-6 rounded-md bg-amber-500 text-white flex items-center justify-center text-[10px]">FB</span>
            FBAトレンドレーダー
          </span>
          <div className="flex gap-6 text-sm text-stone-400">
            <Link href="/terms" className="inline-flex items-center min-h-[44px] px-1 hover:text-white transition-colors">利用規約</Link>
            <Link href="/privacy" className="inline-flex items-center min-h-[44px] px-1 hover:text-white transition-colors">プライバシーポリシー</Link>
            <Link href="/contact" className="inline-flex items-center min-h-[44px] px-1 hover:text-white transition-colors">お問い合わせ</Link>
          </div>
          <p className="text-xs text-stone-400">© 2026 FBAトレンドレーダー</p>
        </div>
      </footer>

      <StickyMobileCTA />
    </div>
  );
}

import { createClient } from "@supabase/supabase-js";

/**
 * 公開カテゴリページ（/trends/[category]）の元データ。
 *
 * 匿名キーで読む。trend_items は RLS で anon の select だけ許可してある。
 * 週次ジョブ（scripts/collect_trends.py の save_trend_items）が毎週書き込む。
 */

export const TREND_CATEGORIES = [
  { slug: "pet", name: "ペット用品", amazon: "pet-supplies" },
  { slug: "outdoor", name: "アウトドア", amazon: "sports" },
  { slug: "kitchen", name: "キッチン", amazon: "kitchen" },
  { slug: "beauty", name: "ビューティー", amazon: "beauty" },
  { slug: "baby", name: "ベビー", amazon: "baby" },
] as const;

export type TrendCategory = (typeof TREND_CATEGORIES)[number];

export type TrendItem = {
  rank: number;
  title: string;
  price: string | null;
  price_value: number | null;
  url: string | null;
  asin: string | null;
};

export function categoryBySlug(slug: string): TrendCategory | undefined {
  return TREND_CATEGORIES.find((c) => c.slug === slug);
}

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export type CategoryTrend = {
  weekLabel: string | null;
  items: TrendItem[];
};

/** そのカテゴリの最新週のTOPを返す。取れなければ空で返し、ページは説明だけ出す。 */
export async function getCategoryTrend(
  categoryName: string,
  limit = 10,
): Promise<CategoryTrend> {
  const sb = client();
  if (!sb) return { weekLabel: null, items: [] };

  try {
    // 最新の週を1行だけ引いてから、その週のTOPを取る。
    const latest = await sb
      .from("trend_items")
      .select("week_label")
      .eq("category", categoryName)
      .order("week_label", { ascending: false })
      .limit(1)
      .maybeSingle();

    const weekLabel = latest.data?.week_label ?? null;
    if (!weekLabel) return { weekLabel: null, items: [] };

    const rows = await sb
      .from("trend_items")
      .select("rank,title,price,price_value,url,asin")
      .eq("category", categoryName)
      .eq("week_label", weekLabel)
      .order("rank", { ascending: true })
      .limit(limit);

    return { weekLabel, items: (rows.data ?? []) as TrendItem[] };
  } catch {
    // 公開ページなので、DBが落ちていても本文は出す
    return { weekLabel: null, items: [] };
  }
}

/** 「2026-W50」を「2026年 第50週」にする */
export function formatWeek(weekLabel: string | null): string | null {
  if (!weekLabel) return null;
  const m = weekLabel.match(/^(\d{4})-W(\d{1,2})$/);
  return m ? `${m[1]}年 第${Number(m[2])}週` : weekLabel;
}

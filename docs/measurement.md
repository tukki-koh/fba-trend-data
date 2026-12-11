# 計測：どこを見れば効果が分かるか

最終更新: 2026-12-11

いまは有料顧客ゼロ。見るべきは売上ではなく、**ファネルのどこで止まっているか**。

## ファネルと、その数字の置き場所

| 段階 | 指標 | 見る場所 |
|---|---|---|
| 1. 来訪 | ページ別の表示数 | Vercel ダッシュボード → Analytics |
| 2. 登録 | `free_sample_signup` イベント（`source` つき） | 同上 → Events |
| 3. 登録の流入元 | `members.source` / `landing_path` | 下のSQL |
| 4. サンプル到達 | 配信メールの送信結果 | Resend のダッシュボード |
| 5. 課金入口 | `checkout_start` イベント（`plan` つき） | Vercel Analytics → Events |
| 6. 成約 | `members.status = 'active'` | 下のSQL / Stripe |

`source` の値：`hero`（ヒーローのフォーム）/ `free_sample`（LP下部）/ `trends_pet` などカテゴリページ。

## そのまま貼れるSQL

```sql
-- 流入元ごとの登録数（直近30日）
select coalesce(source, '(不明)') as source,
       count(*) as signups,
       count(*) filter (where status = 'active') as paid
from members
where created_at > now() - interval '30 days'
group by 1
order by signups desc;
```

```sql
-- カテゴリページがどれだけ登録を生んだか
select landing_path, count(*) as signups
from members
where landing_path like '/trends/%'
group by 1
order by 2 desc;
```

```sql
-- 週ごとの登録推移
select date_trunc('week', created_at)::date as week, count(*) as signups
from members
group by 1 order by 1 desc limit 12;
```

## 判断の目安

数が少ないうちは率を見ても揺れるだけなので、**実数**で見る。

- 登録が週0件 → 集客そのものが足りない。LPではなくX・カテゴリページを増やす
- 登録はあるが `checkout_start` が0 → サンプルの中身か、料金の見せ方の問題
- `checkout_start` はあるが `active` にならない → 決済画面で止まっている。Stripeのログを見る

## 注意

- Vercel Analytics はCookieを使わないため同意バナーは不要。
- `source` は登録時に初めて記録されるので、**2026-12-11 より前の登録には入っていない**。
- イベント数は本番（Vercel上）でのみ集計される。ローカルの `npm run dev` では飛ばない。

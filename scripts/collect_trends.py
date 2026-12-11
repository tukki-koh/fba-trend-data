"""
毎週月曜日に GitHub Actions から自動実行されるスクリプト。
Amazon公開ベストセラーページ（無料・APIキー不要）からデータを収集し、
PDFレポートを生成して Supabase Storage にアップロード → 会員全員にメール送信。
さらに note.com へ週次トレンド記事を自動投稿。

必要な環境変数:
  SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY,
  FROM_EMAIL, NEXT_PUBLIC_SITE_URL,
  NOTE_SESSION_COOKIE (任意), NOTE_USER_SLUG (任意)
"""

import os
import json
import time
import datetime
import random
import requests
from bs4 import BeautifulSoup
from typing import Any

# ────────────────────────────────────────────
# 設定
# ────────────────────────────────────────────
def _get_secret(name: str, required: bool = True) -> str:
    """環境変数を取得し、非ASCII文字が含まれていれば早期エラー"""
    val = os.environ.get(name, "")
    if not val and required:
        raise RuntimeError(
            f"[ERROR] GitHub Secret '{name}' が未設定です。"
            "リポジトリの Settings → Secrets → Actions で確認してください。"
        )
    non_ascii = [(i, c) for i, c in enumerate(val) if ord(c) > 127]
    if non_ascii:
        pos, char = non_ascii[0]
        raise RuntimeError(
            f"[ERROR] GitHub Secret '{name}' に日本語などの非ASCII文字が含まれています！\n"
            f"  位置 {pos} に文字 '{char}' (U+{ord(char):04X}) があります。\n"
            f"  Supabaseダッシュボード → Project Settings → API から正しいキーをコピーして"
            "GitHubのSecretsを更新してください。"
        )
    return val

SUPABASE_URL   = _get_secret("SUPABASE_URL").rstrip("/")
SUPABASE_KEY   = _get_secret("SUPABASE_SERVICE_KEY")
RESEND_API_KEY = _get_secret("RESEND_API_KEY", required=False)
FROM_EMAIL     = _get_secret("FROM_EMAIL", required=False)
SITE_URL       = _get_secret("NEXT_PUBLIC_SITE_URL", required=False)
# note.com 用（任意。RUN_MODE=note 時のみ使用）
NOTE_EMAIL_VAL    = _get_secret("NOTE_EMAIL",    required=False)
NOTE_PASSWORD_VAL = _get_secret("NOTE_PASSWORD", required=False)

TODAY      = datetime.date.today()
ISO_WEEK   = TODAY.strftime("%Y-W%V")
REPORT_DIR = "/tmp/reports"
os.makedirs(REPORT_DIR, exist_ok=True)

# Amazon JP ベストセラーカテゴリ（公開URL）
CATEGORIES = {
    "ペット用品":    "https://www.amazon.co.jp/gp/bestsellers/pet-supplies/",
    "アウトドア":    "https://www.amazon.co.jp/gp/bestsellers/sports/",
    "キッチン":      "https://www.amazon.co.jp/gp/bestsellers/kitchen/",
    "ビューティー":  "https://www.amazon.co.jp/gp/bestsellers/beauty/",
    "ベビー":        "https://www.amazon.co.jp/gp/bestsellers/baby/",
}

# ブロック対策のための User-Agent ローテーション
USER_AGENTS = [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
]

def make_headers() -> dict[str, str]:
    return {
        "User-Agent":      random.choice(USER_AGENTS),
        "Accept-Language": "ja-JP,ja;q=0.9",
        "Accept":          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

# ────────────────────────────────────────────
# 1. Amazon ベストセラーページをスクレイピング
# ────────────────────────────────────────────
def scrape_bestsellers(url: str) -> list[dict[str, Any]]:
    """Amazon の公開ベストセラーページから商品情報を取得"""
    # セッションとリトライ設定
    session = requests.Session()
    headers = make_headers()
    headers.update({
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Upgrade-Insecure-Requests": "1",
    })

    html = ""
    for attempt in range(3):
        try:
            resp = session.get(url, headers=headers, timeout=20)
            resp.raise_for_status()
            html = resp.text
            if "api-services-support@amazon.com" in html or len(html) < 5000:
                print(f"  [WARN] ブロック検知 attempt={attempt+1}, retrying...")
                time.sleep(random.uniform(8, 15))
                continue
            break
        except Exception as e:
            print(f"[WARN] fetch failed attempt={attempt+1}: {url} → {e}")
            time.sleep(random.uniform(5, 10))

    if not html:
        return []

    soup = BeautifulSoup(html, "html.parser")
    products = []

    # カードセレクター（Amazon HTMLの複数パターンに対応）
    cards = (
        soup.select("div.zg-grid-general-faceout")
        or soup.select("li.zg-item-immersion")
        or soup.select("div[data-asin]")
        or soup.select("div.p13n-gridRow div[data-index]")
    )

    # タイトル取得用セレクター（優先度順）
    # 2024-2025 Amazon JP: タイトルは div[class*="line-clamp-2"] に入っている
    # ハッシュ付きクラス名（例: _cDEzb_p13n-sc-css-line-clamp-2_EWgCb）は
    # デプロイごとに変わるため、部分一致セレクターで対応する
    TITLE_SELECTORS = [
        "div[class*='line-clamp-2']",     # 実際のAmazon JP HTML（最優先）
        "span[class*='line-clamp-2']",
        "div[class*='line-clamp-1']",
        "span[class*='line-clamp-1']",
        "div[class*='line-clamp-3']",
        "span[class*='line-clamp-3']",
        "div.p13n-sc-truncate-desktop-type2",
        "div[class*='truncate']",
        "img[alt]",  # altテキストをフォールバックに使う
    ]
    PRICE_SELECTORS = [
        "span[class*='p13n-sc-price']",   # 実際のAmazon JP HTML（最優先）
        "span.p13n-sc-price",
        "span.a-price .a-offscreen",
        "span[class*='price']",
        "span.a-color-price",
    ]

    for i, card in enumerate(cards[:20], 1):
        # タイトル
        title = ""
        for sel in TITLE_SELECTORS:
            el = card.select_one(sel)
            if el:
                if sel == "img[alt]":
                    title = el.get("alt", "").strip()
                else:
                    title = el.get_text(strip=True)
                if title and title != "商品名取得中":
                    break

        # ASINをhrefから抽出
        asin = ""
        asin_el = card.select_one("a[href*='/dp/']")
        if not asin_el:
            asin_el = card.select_one("a[href*='/gp/product/']")
        if asin_el:
            href = asin_el.get("href", "")
            for marker in ["/dp/", "/gp/product/"]:
                if marker in href:
                    after = href.split(marker)[1]
                    asin = after.split("/")[0].split("?")[0]
                    break

        # data-asin属性からも試みる
        if not asin:
            asin = card.get("data-asin", "")

        # タイトルがまだ空なら画像altを試みる
        if not title:
            img = card.select_one("img")
            if img:
                title = img.get("alt", "").strip()
        if not title:
            title = f"商品{i}"

        # 価格
        price = ""
        for sel in PRICE_SELECTORS:
            el = card.select_one(sel)
            if el:
                price = el.get_text(strip=True)
                if price:
                    break

        products.append({
            "rank":  i,
            "title": title[:50],
            "price": price or "-",
            "asin":  asin,
            "url":   f"https://www.amazon.co.jp/dp/{asin}" if asin else "",
        })

    print(f"  → {len(products)}件取得 (タイトル取得済: {sum(1 for p in products if p['title'] not in ['商品名取得中', ''] and not p['title'].startswith('商品'))}件)")
    # リクエスト間隔（ブロック対策）
    time.sleep(random.uniform(5, 10))
    return products


def build_trend_data() -> dict[str, list[dict[str, Any]]]:
    result: dict[str, list[dict[str, Any]]] = {}
    for cat_name, url in CATEGORIES.items():
        print(f"  → {cat_name} を収集中...")
        result[cat_name] = scrape_bestsellers(url)
    return result

# ────────────────────────────────────────────
# 2. PDF 生成
# ────────────────────────────────────────────
def generate_pdf(trend_data: dict[str, Any]) -> str:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib import colors
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.cidfonts import UnicodeCIDFont

    pdfmetrics.registerFont(UnicodeCIDFont("HeiseiKakuGo-W5"))

    pdf_path = os.path.join(REPORT_DIR, f"report_{ISO_WEEK}.pdf")
    doc = SimpleDocTemplate(pdf_path, pagesize=A4,
                            rightMargin=15*mm, leftMargin=15*mm,
                            topMargin=15*mm, bottomMargin=15*mm)

    styles   = getSampleStyleSheet()
    jp_style = ParagraphStyle("JP", fontName="HeiseiKakuGo-W5", fontSize=10, leading=14)
    story    = []

    # ─ タイトル ─
    story.append(Paragraph(
        f'<font name="HeiseiKakuGo-W5" size="18"><b>FBAトレンドレーダー {ISO_WEEK}</b></font>',
        styles["Title"]
    ))
    story.append(Paragraph(
        f'<font name="HeiseiKakuGo-W5">配信日: {TODAY.strftime("%Y年%m月%d日（月）")}</font>',
        jp_style
    ))
    story.append(Spacer(1, 8*mm))

    # ─ カテゴリ別テーブル ─
    for cat, products in trend_data.items():
        story.append(Paragraph(
            f'<font name="HeiseiKakuGo-W5" size="13"><b>■ {cat} ランキング</b></font>',
            styles["Heading2"]
        ))
        story.append(Spacer(1, 2*mm))

        if not products:
            story.append(Paragraph(
                '<font name="HeiseiKakuGo-W5">データ取得できませんでした。次週再試行します。</font>',
                jp_style
            ))
        else:
            table_data = [["順位", "商品名", "価格"]]
            for p in products[:10]:
                table_data.append([
                    str(p["rank"]),
                    Paragraph(f'<font name="HeiseiKakuGo-W5">{p["title"]}</font>', jp_style),
                    p["price"],
                ])
            t = Table(table_data, colWidths=[12*mm, 130*mm, 28*mm])
            t.setStyle(TableStyle([
                ("BACKGROUND",     (0, 0), (-1, 0), colors.HexColor("#f97316")),
                ("TEXTCOLOR",      (0, 0), (-1, 0), colors.white),
                ("FONTNAME",       (0, 0), (-1, 0), "HeiseiKakuGo-W5"),
                ("FONTSIZE",       (0, 0), (-1, 0), 9),
                ("FONTNAME",       (0, 1), (0, -1), "HeiseiKakuGo-W5"),
                ("FONTNAME",       (2, 1), (2, -1), "HeiseiKakuGo-W5"),
                ("FONTSIZE",       (0, 1), (-1, -1), 8),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#fff7ed")]),
                ("GRID",           (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e7eb")),
                ("VALIGN",         (0, 0), (-1, -1), "MIDDLE"),
            ]))
            story.append(t)
        story.append(Spacer(1, 7*mm))

    # ─ フッター ─
    story.append(Spacer(1, 4*mm))
    story.append(Paragraph(
        f'<font name="HeiseiKakuGo-W5" size="8" color="#9ca3af">'
        f'© FBAトレンドレーダー — マイページ: {SITE_URL}/dashboard</font>',
        jp_style
    ))

    doc.build(story)
    print(f"[OK] PDF 生成: {pdf_path}")
    return pdf_path

# ────────────────────────────────────────────
# 3. Supabase Storage にアップロード
# ────────────────────────────────────────────
def upload_to_supabase(pdf_path: str) -> str:
    storage_path = f"reports/{ISO_WEEK}/report.pdf"
    with open(pdf_path, "rb") as f:
        content = f.read()

    url = f"{SUPABASE_URL}/storage/v1/object/reports/{storage_path}"
    headers = {
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type":  "application/pdf",
        "x-upsert":      "true",
    }
    resp = requests.post(url, headers=headers, data=content, timeout=60)
    resp.raise_for_status()
    print(f"[OK] Supabase アップロード完了: {storage_path}")
    return storage_path


def save_report_record(storage_path: str) -> None:
    url = f"{SUPABASE_URL}/rest/v1/reports"
    headers = {
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "apikey":        SUPABASE_KEY,
        "Content-Type":  "application/json",
        "Prefer":        "resolution=merge-duplicates",
    }
    body = {
        "week_label":   ISO_WEEK,
        "plan":         "standard",
        "file_path":    storage_path,
        "published_at": datetime.datetime.utcnow().isoformat(),
    }
    resp = requests.post(url, headers=headers, json=body, timeout=10)
    resp.raise_for_status()
    print("[OK] DBレコード保存完了")

def save_trend_items(trend_data: dict) -> None:
    """週次データを trend_items に構造化して保存する。

    これまで成果物はPDFだけで、DBに問い合わせられる形が無かった。
    公開カテゴリページ（/trends/<カテゴリ>）はこのテーブルを読むので、
    ここが書かれないとページが空になる。
    失敗してもメール配信は止めない（配信が本体のため）。
    """
    rows = []
    for category, items in trend_data.items():
        for i, it in enumerate(items[:20], start=1):
            price = (it.get("price") or "").strip()
            digits = "".join(ch for ch in price if ch.isdigit())
            rows.append({
                "week_label":  ISO_WEEK,
                "category":    category,
                "rank":        i,
                "title":       (it.get("title") or "").strip()[:300],
                "price":       price or None,
                "price_value": int(digits) if digits else None,
                "asin":        (it.get("asin") or None),
                "url":         (it.get("url") or None),
            })
    if not rows:
        print("[WARN] trend_items: 保存対象が0件のためスキップ")
        return

    url = f"{SUPABASE_URL}/rest/v1/trend_items?on_conflict=week_label,category,rank"
    headers = {
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "apikey":        SUPABASE_KEY,
        "Content-Type":  "application/json",
        "Prefer":        "resolution=merge-duplicates",
    }
    try:
        resp = requests.post(url, headers=headers, json=rows, timeout=30)
        resp.raise_for_status()
        print(f"[OK] trend_items 保存完了（{len(rows)}件）")
    except Exception as e:
        print(f"[WARN] trend_items 保存に失敗（配信は続行）: {e}")


# ────────────────────────────────────────────
# 4. 会員全員にメール送信（Resend）
# ────────────────────────────────────────────
def get_active_members() -> list[str]:
    url = f"{SUPABASE_URL}/rest/v1/members?status=eq.active&select=email"
    headers = {
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "apikey":        SUPABASE_KEY,
    }
    resp = requests.get(url, headers=headers, timeout=10)
    resp.raise_for_status()
    return [m["email"] for m in resp.json()]


def send_report_emails(emails: list[str]) -> None:
    if not emails:
        print("[SKIP] アクティブ会員なし")
        return

    dashboard_url = f"{SITE_URL}/dashboard"
    html = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;background:#f9fafb;padding:20px;border-radius:12px">
      <div style="background:#f97316;padding:20px 24px;border-radius:10px;margin-bottom:16px">
        <h1 style="color:white;margin:0;font-size:18px">FBAトレンドレーダー</h1>
        <p style="color:#fff7ed;margin:6px 0 0;font-size:13px">
          {TODAY.strftime("%Y年%m月%d日")} 週次レポートが届きました 📦
        </p>
      </div>
      <div style="background:white;padding:24px;border-radius:10px">
        <p style="color:#374151;font-size:14px;line-height:1.7">
          今週のAmazon JPベストセラートレンドをまとめました。<br>
          マイページからPDFレポートをダウンロードしてご確認ください。
        </p>
        <a href="{dashboard_url}"
           style="display:inline-block;background:#f97316;color:white;
                  padding:12px 28px;border-radius:999px;text-decoration:none;
                  font-weight:bold;font-size:14px;margin-top:8px">
          レポートをダウンロード →
        </a>
        <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb">
        <p style="font-size:12px;color:#9ca3af">
          プランの変更・解約は
          <a href="{dashboard_url}" style="color:#f97316">マイページ</a>
          からいつでも可能です。
        </p>
      </div>
    </div>
    """

    for i in range(0, len(emails), 100):
        chunk = emails[i:i + 100]
        resp = requests.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {RESEND_API_KEY}",
                "Content-Type":  "application/json",
            },
            json={
                "from":    FROM_EMAIL,
                "to":      chunk,
                "subject": f"【FBAトレンドレーダー】{TODAY.strftime('%m/%d')} 週次レポート配信",
                "html":    html,
            },
            timeout=30,
        )
        resp.raise_for_status()
        print(f"[OK] {len(chunk)} 名に送信完了")

# ────────────────────────────────────────────
# 5. note.com 用ビジュアル生成 & 自動投稿
# ────────────────────────────────────────────
import io
import glob
import subprocess
import traceback
import urllib.parse
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib import font_manager as fm
from PIL import Image, ImageDraw, ImageFont


# ── フォント設定 ──────────────────────────────
FONT_CANDIDATES = [
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJKjp-Regular.otf",
    "/usr/share/fonts/truetype/noto/NotoSansCJKjp-Regular.otf",
    "/usr/share/fonts/noto-cjk/NotoSansCJKjp-Regular.otf",
    "/usr/share/fonts/opentype/noto/NotoSansCJKjp-Regular.otf",
    "/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc",
    "/Library/Fonts/Arial Unicode.ttf",
]

# PIL用テキスト: 絵文字をテキスト代替に置換（latin-1エラー防止）
_EMOJI_MAP = {
    "📦": "[FBA]", "📊": "[DATA]", "🗓": "", "✅": "■",
    "🔥": ">>", "💡": ">>", "🥇": "1.", "🥈": "2.", "🥉": "3.",
    "🐾": "[PET]", "⛺": "[OUT]", "🍳": "[KIT]", "💄": "[BTY]", "👶": "[BBY]",
    "📬": "[MAIL]", "👉": ">>", "★": "*",
}

def _pil_safe(text: str) -> str:
    """PIL描画用: 絵文字や4バイト文字をASCII代替に置換"""
    for emoji, replacement in _EMOJI_MAP.items():
        text = text.replace(emoji, replacement)
    # BMP外のコードポイント（U+10000以上）を除去
    return "".join(c for c in text if ord(c) < 0x10000)


def _find_font() -> str | None:
    # 1. 既知パスを直接確認
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            print(f"  [font] found (static): {p}")
            return p

    # 2. globで動的検索
    patterns = [
        "/usr/share/fonts/**/*CJK*Regular*.ttc",
        "/usr/share/fonts/**/*CJK*Regular*.otf",
        "/usr/share/fonts/**/*Noto*CJK*.ttc",
        "/usr/share/fonts/**/*Noto*CJK*.otf",
        "/usr/share/fonts/**/*Noto*JP*.otf",
        "/usr/share/fonts/**/*Noto*JP*.ttf",
        "/usr/share/fonts/**/*.ttc",
        "/usr/share/fonts/**/*.otf",
    ]
    for pattern in patterns:
        matches = glob.glob(pattern, recursive=True)
        if matches:
            print(f"  [font] found (glob): {matches[0]}")
            return matches[0]

    # 3. fc-matchで検索
    try:
        result = subprocess.run(
            ["fc-match", ":lang=ja", "-f", "%{file}"],
            capture_output=True, text=True, timeout=5
        )
        path = result.stdout.strip()
        if path and os.path.exists(path):
            print(f"  [font] found (fc-match): {path}")
            return path
    except Exception as e:
        print(f"  [font] fc-match failed: {e}")

    print("  [font] WARNING: No Japanese font found, using default")
    return None


def _setup_mpl_font() -> None:
    fp = _find_font()
    if fp:
        fm.fontManager.addfont(fp)
        prop = fm.FontProperties(fname=fp)
        plt.rcParams["font.family"] = prop.get_name()
    plt.rcParams["axes.unicode_minus"] = False


# ── ① ヘッダー画像（1200×630 OGPサイズ） ──────
def generate_header_image() -> bytes:
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), "#1c1c2e")
    draw = ImageDraw.Draw(img)

    # オレンジのグラデーション帯
    for i in range(H):
        r = int(249 - (249 - 234) * i / H)
        g = int(115 - (115 - 88) * i / H)
        b = int(22 - (22 - 12) * i / H)
        draw.line([(0, i), (W, i)], fill=(r, g, b))

    # 暗いオーバーレイで文字読みやすく
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 120))
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"))
    draw = ImageDraw.Draw(img)

    font_path = _find_font()

    def pil_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        if font_path:
            try:
                return ImageFont.truetype(font_path, size)
            except Exception as e:
                print(f"  [font] truetype({size}) failed: {e}")
        # Pillow 10+: load_default with size avoids latin-1 issue
        try:
            return ImageFont.load_default(size=size)
        except TypeError:
            return ImageFont.load_default()

    # ロゴバッジ（絵文字なしテキスト）
    draw.rounded_rectangle([(60, 60), (420, 120)], radius=10, fill="#f97316")
    draw.text((75, 72), _pil_safe("FBAトレンドレーダー"), font=pil_font(30), fill="white")

    # メインタイトル
    draw.text((60, 150), "Amazon FBA", font=pil_font(90), fill="white")
    draw.text((60, 255), _pil_safe("今週の売れ筋完全レポート"), font=pil_font(58), fill="#fed7aa")

    # 週ラベル（全角スペース→半角に変換）
    week_label = _pil_safe(f"{ISO_WEEK}  |  毎週火曜 21:00 更新")
    draw.text((60, 360), week_label, font=pil_font(32), fill="#fde68a")

    # 下部バー
    draw.rectangle([(0, 520), (W, 630)], fill="#0f0f1a")
    badges = [
        _pil_safe("■ 全5カテゴリ"),
        _pil_safe("■ TOP10公開"),
        _pil_safe("■ 価格データつき"),
        _pil_safe("■ 無料で読める"),
    ]
    x = 60
    for b in badges:
        draw.text((x, 548), b, font=pil_font(26), fill="#f97316")
        x += 280

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ── ② カテゴリ別横棒グラフ ───────────────────
def generate_category_chart(cat_name: str, products: list[dict]) -> bytes:
    _setup_mpl_font()
    if not products:
        return b""

    items = products[:8]
    labels = []
    for p in items:
        t = p["title"]
        labels.append(t[:18] + "…" if len(t) > 18 else t)

    ranks  = [p["rank"] for p in items]
    values = [len(items) + 1 - r for r in ranks]   # 1位が最大値

    fig, ax = plt.subplots(figsize=(11, 5.5))
    fig.patch.set_facecolor("#fafafa")
    ax.set_facecolor("#fafafa")

    colors_bar = ["#f97316" if i == 0 else "#fb923c" if i == 1 else "#fdba74"
                  for i in range(len(items))]
    bars = ax.barh(labels[::-1], values[::-1], color=colors_bar[::-1],
                   edgecolor="white", linewidth=1.2, height=0.65)

    # 価格ラベル
    for bar, p in zip(bars[::-1], items):
        price = p.get("price", "-")
        if price and price != "-":
            ax.text(bar.get_width() + 0.08, bar.get_y() + bar.get_height() / 2,
                    price, va="center", ha="left", fontsize=9.5, color="#374151",
                    fontweight="bold")

    # ランク番号
    for bar, rank in zip(bars[::-1], ranks):
        ax.text(0.12, bar.get_y() + bar.get_height() / 2,
                f"{rank}位", va="center", ha="left", fontsize=9, color="white",
                fontweight="bold")

    ax.set_xlim(0, len(items) + 1.8)
    ax.set_xlabel("")
    ax.set_title(f"{cat_name}  ランキング TOP{len(items)}",
                 fontsize=15, fontweight="bold", pad=14, color="#1c1c2e")
    ax.xaxis.set_visible(False)
    for spine in ["top", "right", "bottom"]:
        ax.spines[spine].set_visible(False)
    ax.spines["left"].set_color("#e5e7eb")

    gold  = mpatches.Patch(color="#f97316", label="1位")
    silv  = mpatches.Patch(color="#fb923c", label="2位")
    brnz  = mpatches.Patch(color="#fdba74", label="3位〜")
    ax.legend(handles=[gold, silv, brnz], loc="lower right",
              fontsize=9, framealpha=0.7)

    plt.tight_layout()
    buf = io.BytesIO()
    plt.savefig(buf, format="PNG", dpi=150, bbox_inches="tight",
                facecolor="#fafafa", edgecolor="none")
    plt.close()
    return buf.getvalue()


# ── ③ 全カテゴリ比較サマリーグラフ ──────────
def generate_summary_chart(trend_data: dict[str, list[dict]]) -> bytes:
    _setup_mpl_font()

    cats   = list(trend_data.keys())
    counts = [len(v) for v in trend_data.values()]

    fig, ax = plt.subplots(figsize=(10, 4))
    fig.patch.set_facecolor("#fafafa")
    ax.set_facecolor("#fafafa")

    bar_colors = ["#f97316", "#fb923c", "#fdba74", "#fed7aa", "#ffedd5"]
    bars = ax.bar(cats, counts, color=bar_colors[:len(cats)],
                  edgecolor="white", linewidth=1.5, width=0.55)

    for bar, cnt in zip(bars, counts):
        ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.3,
                f"{cnt}商品", ha="center", va="bottom", fontsize=11,
                fontweight="bold", color="#374151")

    ax.set_ylim(0, max(counts) + 4)
    ax.set_ylabel("取得商品数", fontsize=11, color="#6b7280")
    ax.set_title("今週のカテゴリ別データ取得数",
                 fontsize=14, fontweight="bold", pad=12, color="#1c1c2e")
    ax.yaxis.set_visible(False)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color("#e5e7eb")
    ax.tick_params(axis="x", labelsize=12)

    plt.tight_layout()
    buf = io.BytesIO()
    plt.savefig(buf, format="PNG", dpi=150, bbox_inches="tight",
                facecolor="#fafafa", edgecolor="none")
    plt.close()
    return buf.getvalue()


# ── ④ 画像をSupabase Storageにアップロード ──
def _ensure_public_bucket(bucket: str = "note-images") -> None:
    url     = f"{SUPABASE_URL}/storage/v1/bucket/{bucket}"
    headers = {"Authorization": f"Bearer {SUPABASE_KEY}", "Content-Type": "application/json"}
    r = requests.get(url, headers=headers, timeout=10)
    if r.status_code == 400 or (r.status_code == 200 and not r.json().get("public")):
        requests.post(f"{SUPABASE_URL}/storage/v1/bucket",
                      headers=headers,
                      json={"id": bucket, "name": bucket, "public": True},
                      timeout=10)
    elif r.status_code == 404:
        requests.post(f"{SUPABASE_URL}/storage/v1/bucket",
                      headers=headers,
                      json={"id": bucket, "name": bucket, "public": True},
                      timeout=10)


def upload_note_image(image_bytes: bytes, filename: str) -> str:
    """画像をSupabase公開バケットにアップしてpublic URLを返す"""
    _ensure_public_bucket()
    # ファイル名をASCII安全にパーセントエンコード
    safe_filename = urllib.parse.quote(filename, safe="-._~")
    path = f"{ISO_WEEK}/{safe_filename}"
    url  = f"{SUPABASE_URL}/storage/v1/object/note-images/{path}"
    headers = {
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type":  "image/png",
        "x-upsert":      "true",
    }
    resp = requests.post(url, headers=headers, data=image_bytes, timeout=30)
    print(f"  [upload] {filename} → {resp.status_code}")
    public_path = f"{ISO_WEEK}/{urllib.parse.quote(filename, safe='-._~')}"
    return f"{SUPABASE_URL}/storage/v1/object/public/note-images/{public_path}"


# ── ⑤ 記事本文ビルド ────────────────────────

def _pick_title(iso_week: str) -> str:
    """週番号をシードにしてタイトルを3パターンからランダム選択"""
    week_num = int(iso_week.split("W")[-1]) if "W" in iso_week else 0
    patterns = [
        f"【{iso_week}】Amazon FBA 売れ筋ランキング — 今週のカテゴリ別トレンドまとめ",
        f"【{iso_week}】FBA仕入れ参考データ：今週Amazonで売れているもの",
        f"【{iso_week}】Amazon売れ筋ウィークリー — カテゴリ5本分のランキングデータ",
    ]
    return patterns[week_num % len(patterns)]


def _intro_text(trend_data: dict[str, Any], date_str: str, iso_week: str) -> list[str]:
    """書き出しを週・季節などの要素でバリエーション化する。シードは (年, 週番号) の組み合わせ。"""
    year = TODAY.year
    week_num = int(iso_week.split("W")[-1]) if "W" in iso_week else 0
    rng = random.Random(year * 100 + week_num)

    total_products = sum(len(v) for v in trend_data.values())
    cat_count = len(trend_data)

    month = TODAY.month
    if month in (12, 1, 2):
        season_note = "年明け・冬場の需要が価格帯に反映されている時期です。"
    elif month in (3, 4, 5):
        season_note = "春の生活リセット需要が動き始める季節です。"
    elif month in (6, 7, 8):
        season_note = "夏のアウトドア・熱中症対策系が例年動きやすい時期です。"
    else:
        season_note = "秋冬ギフト需要が絡んでくる時期で、例年ランキングの入れ替わりが多くなります。"

    variants = [
        [
            f"{date_str}付けのAmazonベストセラーデータを集計しました。",
            f"今週は{cat_count}カテゴリ・計{total_products}商品分のランキングを取得しています。",
            season_note,
            "各カテゴリの1位商品・価格帯・順位の偏りをまとめたので、仕入れの参考にしてください。",
        ],
        [
            f"週次でAmazonの公開ベストセラーページからデータを拾っています（{date_str}更新分）。",
            f"今回は{cat_count}カテゴリで合計{total_products}件のランキングデータが取れました。",
            "数字はランキング上位に出ているものの記録です。",
            "実際の仕入れ判断は利益率・在庫回転・競合数と合わせて判断してください。",
        ],
        [
            f"今週（{iso_week}）のAmazon売れ筋データを整理しました。",
            f"{cat_count}カテゴリ・{total_products}商品のランキングを確認しています。",
            season_note,
            "1位商品だけでなく、2〜5位の価格帯と商品の傾向も読むと仕入れ候補が広がります。",
        ],
    ]

    return rng.choice(variants)


def _category_comment(cat: str, products: list[dict]) -> list[str]:
    """カテゴリごとの自然な分析コメントを生成する"""
    if not products:
        return []

    top1 = products[0]
    top1_title = top1["title"][:22]
    top1_price = top1.get("price") or "-"

    prices = []
    for p in products[:10]:
        try:
            raw = (p.get("price") or "").replace("￥", "").replace(",", "").strip()
            prices.append(int(raw))
        except (ValueError, AttributeError):
            pass

    if prices:
        avg_price = int(sum(prices) / len(prices))
        min_price = min(prices)
        max_price = max(prices)
        price_range_text = f"TOP10の価格帯は{min_price:,}〜{max_price:,}円、平均{avg_price:,}円前後でした。"
    else:
        price_range_text = ""

    cat_context = {
        "ペット用品": "消耗品系（フード・砂・シーツ）はリピート購入が多く、ランキングが安定しやすい傾向があります。",
        "アウトドア":  "季節や天候の影響を受けやすく、週によってランキングの入れ替わりが大きいカテゴリです。",
        "キッチン":    "低価格の消耗品と中〜高価格の調理器具が混在しており、価格帯の振れ幅が広いカテゴリです。",
        "ビューティー": "ドラッグストアとの競合がある分、Amazonで売れているものは価格優位性があるものが中心です。",
        "ベビー":      "安全性への信頼度が購買に直結するため、レビュー数・評価が高い商品が上位に集まりやすいです。",
    }
    context = cat_context.get(cat, "")

    lines = []
    if top1_price != "-":
        lines.append(f"今週の{cat}カテゴリは「{top1_title}」が1位でした。価格は{top1_price}。")
    else:
        lines.append(f"今週の{cat}カテゴリは「{top1_title}」が1位でした。")

    if price_range_text:
        lines.append(price_range_text)
    if context:
        lines.append(context)

    return lines


def _build_summary_comment(trend_data: dict[str, Any]) -> list[str]:
    """今週の傾向を自動分析してまとめコメントを生成する"""
    lines = []

    sorted_by_count = sorted(trend_data.items(), key=lambda x: len(x[1]), reverse=True)
    if sorted_by_count:
        top_cat = sorted_by_count[0][0]
        lines.append(f"今週は**{top_cat}**のデータ取得数が最も多く、ランキング上位の商品数が揃っていました。")

    cat_avg_prices: dict[str, int] = {}
    for cat, products in trend_data.items():
        prices = []
        for p in products[:5]:
            try:
                raw = (p.get("price") or "").replace("￥", "").replace(",", "").strip()
                prices.append(int(raw))
            except (ValueError, AttributeError):
                pass
        if prices:
            cat_avg_prices[cat] = int(sum(prices) / len(prices))

    if len(cat_avg_prices) >= 2:
        high_cat = max(cat_avg_prices, key=cat_avg_prices.__getitem__)
        low_cat  = min(cat_avg_prices, key=cat_avg_prices.__getitem__)
        if high_cat != low_cat:
            lines.append(
                f"TOP5の平均価格が最も高かったのは**{high_cat}**（{cat_avg_prices[high_cat]:,}円前後）、"
                f"最も低かったのは**{low_cat}**（{cat_avg_prices[low_cat]:,}円前後）でした。"
            )

    lines += [
        "",
        "ランキングは週によって入れ替わりがあります。"
        "仕入れ候補に入れた商品は、過去数週のトレンドと合わせて確認することをおすすめします。",
    ]

    return lines


def build_note_article(trend_data: dict[str, Any],
                       image_urls: dict[str, str]) -> str:
    date_str = TODAY.strftime("%Y年%m月%d日")

    header_img  = image_urls.get("header", "")
    summary_img = image_urls.get("summary", "")

    lines = []

    # ─ ヘッダー画像 & タイトル ─
    if header_img:
        lines.append(f"![ヘッダー画像]({header_img})\n")

    lines += [f"# {_pick_title(ISO_WEEK)}", ""]

    # ─ 導入文 ─
    lines += _intro_text(trend_data, date_str, ISO_WEEK)
    lines += ["", "---", ""]

    # ─ データ概要 ─
    lines += ["## 今週のデータ概要", ""]

    if summary_img:
        lines.append(f"![カテゴリ別データ概要]({summary_img})\n")

    lines += [
        "| カテゴリ | 取得商品数 | 今週の1位 |",
        "|---------|-----------|----------|",
    ]
    for cat, products in trend_data.items():
        top = products[0]["title"][:20] + "…" if products else "データなし"
        lines.append(f"| {cat} | {len(products)}商品 | {top} |")

    lines += ["", "---", ""]

    # ─ カテゴリ別詳細 ─
    for cat, products in trend_data.items():
        lines += ["", f"## {cat} ランキング TOP10", ""]

        comment_lines = _category_comment(cat, products)
        if comment_lines:
            lines += comment_lines
            lines.append("")

        chart_img = image_urls.get(f"chart_{cat}", "")
        if chart_img:
            lines.append(f"![{cat}ランキンググラフ]({chart_img})\n")

        if not products:
            lines.append("今週はデータを取得できませんでした。次週再試行します。\n")
            continue

        lines += [
            "| 順位 | 商品名 | 価格 | リンク |",
            "|-----|-------|------|-------|",
        ]
        for p in products[:10]:
            price   = p.get("price", "-") or "-"
            asin    = p.get("asin", "")
            amz_url = f"https://www.amazon.co.jp/dp/{asin}" if asin else ""
            link    = f"[確認]({amz_url})" if amz_url else "-"
            lines.append(f"| {p['rank']}位 | {p['title'][:30]} | {price} | {link} |")

        lines.append("")

    lines += ["---", ""]

    # ─ 今週のまとめ（自動生成） ─
    lines += ["## 今週の傾向まとめ", ""]
    lines += _build_summary_comment(trend_data)

    lines += [
        "",
        "---",
        "",
        "## 詳細データについて",
        "",
        "このページで公開しているのはランキングの上位10件です。",
        "TOP20・週次の価格変動・競合出品数まで含めた詳細レポートは別途ご確認いただけます。",
        "",
        "| プラン | 価格 | 内容 |",
        "|-------|------|------|",
        "| スタンダード | ¥3,980/月 | 全5カテゴリ TOP20・価格データ |",
        "| プロ | ¥9,800/月 | スタンダード＋仕入れ利益率・競合チェック・独自分析 |",
        "",
    ]

    if SITE_URL:
        lines.append(f"[詳細を確認する]({SITE_URL})")
        lines.append("")

    lines += [
        "---",
        "",
        "*データはAmazon公式の公開情報をもとに作成しています。*",
        "*仕入れの最終判断はご自身の責任でお願いします。*",
        "",
        "#Amazon #FBA #せどり #副業 #物販 #Amazonせどり #FBAトレンド #仕入れ",
    ]

    return "\n".join(lines)


# ── ⑥-A Cookie注入ログイン（reCAPTCHA完全回避・推奨） ───────────
def _note_login_from_cookie() -> "requests.Session | None":
    """
    NOTE_SESSION_COOKIE 環境変数からセッションを構築してreCAPTCHAを完全回避する。

    NOTE_SESSION_COOKIE の形式（どちらでも可）:
      ① DevToolsのCookieヘッダーをそのままコピー:
         "_csrft_=abc123; note_gss=xyz...; _session_id=def..."
      ② ブラウザ拡張(EditThisCookie等)でJSON出力:
         [{"name":"_csrft_","value":"abc123","domain":".note.com",...},...]

    取得手順:
      1. note.com にブラウザでログイン
      2. DevTools → Network → note.com へのリクエストを選択
      3. Request Headers の "cookie:" の値をコピー
      4. GitHub Settings → Secrets → NOTE_SESSION_COOKIE に貼り付け
    """
    cookie_str = os.environ.get("NOTE_SESSION_COOKIE", "").strip()
    if not cookie_str:
        return None

    session = requests.Session()
    session.headers.update({
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        ),
        "Accept":          "application/json, text/plain, */*",
        "Accept-Language": "ja-JP,ja;q=0.9",
        "Origin":          "https://note.com",
        "Referer":         "https://note.com/",
    })

    csrf_token = ""

    if cookie_str.startswith("[") or cookie_str.startswith("{"):
        # JSON形式（拡張機能でエクスポート）
        try:
            data = json.loads(cookie_str)
            items = data if isinstance(data, list) else list(data.items())
            for c in items:
                if isinstance(c, dict):
                    n = c.get("name", "")
                    v = c.get("value", "")
                    d = c.get("domain", "note.com").lstrip(".")
                else:
                    n, v, d = c[0], c[1], "note.com"
                session.cookies.set(n, v, domain=d)
                if n == "_csrft_":
                    csrf_token = v
        except Exception as e:
            print(f"  [note][WARN] Cookie JSON解析失敗: {e}")
            return None
    else:
        # "name=value; name2=value2" 形式（DevTools Cookieヘッダー直接コピー）
        for part in cookie_str.split(";"):
            part = part.strip()
            if "=" in part:
                n, _, v = part.partition("=")
                n, v = n.strip(), v.strip()
                session.cookies.set(n, v, domain="note.com")
                if n == "_csrft_":
                    csrf_token = v

    if csrf_token:
        session.headers["X-CSRFToken"] = csrf_token
        print(f"  [note] CSRFトークン設定: {csrf_token[:12]}...")
    else:
        print("  [note][WARN] _csrft_ なし（HttpOnly Cookie）→ 投稿時に取得します")

    # セッション有効確認（複数エンドポイントを試す）
    check_urls = [
        "https://note.com/api/v2/users/current_user",
        "https://note.com/api/v1/users/current_user",
        "https://note.com/api/v3/users/current_user",
    ]
    for check_url in check_urls:
        try:
            resp = session.get(check_url, timeout=10)
            if resp.status_code == 200:
                try:
                    nickname = (
                        resp.json().get("data", {}).get("nickname", "")
                        or resp.json().get("nickname", "不明")
                    )
                except Exception:
                    nickname = "不明"
                print(f"  [note] Cookie認証成功: @{nickname}")
                return session
            elif resp.status_code in (401, 403):
                print(f"  [note][WARN] Cookie認証失敗 ({resp.status_code}) — セッション期限切れの可能性")
                break
            # 404 は次のエンドポイントを試す
        except Exception as e:
            print(f"  [note][WARN] セッション確認エラー ({check_url}): {e}")

    # 検証に失敗しても、NOTE_SESSION_COOKIE が設定されているなら一旦試みる
    # （_note_session_v5 などは有効な可能性がある）
    has_session = any(
        c.name in ("_note_session_v5", "_note_session", "note_session", "note_gss")
        for c in session.cookies
    )
    if has_session:
        print("  [note] セッションCookie検出 → 検証スキップして投稿を試みます")
        return session

    print(
        "  [note][WARN] 有効なセッションCookieが見つかりません\n"
        "  → scripts/get_note_cookie.py を再実行してNOTE_SESSION_COOKIEを更新してください"
    )
    return None


# ── ⑥-B ログイン（Playwright ヘッドレスブラウザ） ──
def _note_login(email: str, password: str) -> requests.Session:
    """Playwrightを使ってnote.comにログインしてSessionを返す"""
    from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

    print("  [note] Playwrightでnote.comにログイン中...")
    saved_cookies: list[dict] = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-blink-features=AutomationControlled",
            ],
        )
        context = browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
            ),
            locale="ja-JP",
            viewport={"width": 1280, "height": 800},
            extra_http_headers={"Accept-Language": "ja-JP,ja;q=0.9,en-US;q=0.8"},
        )
        # webdriver フラグを隠してボット検知を回避
        context.add_init_script(
            "Object.defineProperty(navigator, 'webdriver', {get: () => undefined});"
        )
        page = context.new_page()

        try:
            # ① ログインページへ移動（networkidle で JS 完全ロード待ち）
            page.goto("https://note.com/login", wait_until="networkidle", timeout=30000)
            page.wait_for_timeout(2000)
            print(f"  [note] ログインページ読み込み完了: {page.url}")

            # ② メールアドレス入力（クリック → 実キー入力）
            email_selectors = [
                'input[type="email"]',
                'input[name="login_id"]',
                'input[name="email"]',
                'input[placeholder*="メール"]',
                'input[placeholder*="mail"]',
            ]
            email_filled = False
            for sel in email_selectors:
                try:
                    el = page.wait_for_selector(sel, timeout=3000, state="visible")
                    if el:
                        el.click()
                        page.wait_for_timeout(300)
                        el.type(email, delay=60)   # 実キー入力でイベント発火
                        page.wait_for_timeout(500)
                        print(f"  [note] メール入力完了: {sel}")
                        email_filled = True
                        break
                except PWTimeout:
                    continue
                except Exception as ex:
                    print(f"  [note] メールselector失敗 {sel}: {ex}")
                    continue

            if not email_filled:
                content_snip = page.content()[:3000]
                print(f"  [note] ページHTML(デバッグ): {content_snip}")
                raise RuntimeError("メール入力欄が見つかりません")

            # ③ パスワード欄がまだ非表示なら「次へ」ボタンを押す（2段階フォーム対応）
            pw_visible = False
            pw_el = page.query_selector('input[type="password"]')
            if pw_el:
                try:
                    pw_visible = pw_el.is_visible()
                except Exception:
                    pass

            if not pw_visible:
                print("  [note] パスワード欄が非表示 → 「次へ」ボタンを押す")
                for sel in [
                    'button[type="submit"]',
                    'button:has-text("次へ")',
                    'button:has-text("続ける")',
                    'button:has-text("Next")',
                ]:
                    try:
                        page.click(sel, timeout=3000)
                        page.wait_for_timeout(2500)
                        print(f"  [note] 「次へ」クリック: {sel}")
                        break
                    except Exception:
                        continue

            # ④ パスワード入力
            pw_selectors = [
                'input[type="password"]',
                'input[name="password"]',
                'input[placeholder*="パスワード"]',
            ]
            pw_filled = False
            for sel in pw_selectors:
                try:
                    el = page.wait_for_selector(sel, timeout=5000, state="visible")
                    if el:
                        el.click()
                        page.wait_for_timeout(300)
                        el.type(password, delay=60)
                        page.wait_for_timeout(500)
                        print(f"  [note] パスワード入力完了: {sel}")
                        pw_filled = True
                        break
                except PWTimeout:
                    print(f"  [note] パスワードselector timeout: {sel}")
                    continue
                except Exception as ex:
                    print(f"  [note] パスワードselector失敗 {sel}: {ex}")
                    continue

            if not pw_filled:
                content_snip = page.content()[2000:5000]
                print(f"  [note] パスワード欄なし ページHTML: {content_snip}")
                raise RuntimeError("パスワード入力欄が見つかりません")

            # ⑤ ログインボタンをクリック
            page.wait_for_timeout(400)
            submitted = False
            for sel in [
                'button[type="submit"]',
                'button:has-text("ログイン")',
                'button:has-text("サインイン")',
                'button:has-text("sign in")',
                'input[type="submit"]',
            ]:
                try:
                    page.click(sel, timeout=3000)
                    submitted = True
                    print(f"  [note] ログインボタンクリック: {sel}")
                    break
                except Exception:
                    continue

            if not submitted:
                page.keyboard.press("Enter")
                print("  [note] Enter送信")

            # ⑥ URL変化を待つ（loginページから離れたら成功）
            try:
                page.wait_for_url(
                    lambda url: "note.com/login" not in url,
                    timeout=20000,
                )
                print("  [note] URLが変化 → ログイン成功と判断")
            except PWTimeout:
                print("  [note] URL変化タイムアウト（20秒）、状態を確認中...")

            page.wait_for_timeout(2000)
            current_url = page.url
            print(f"  [note] ログイン後URL: {current_url}")

            if "login" in current_url or "signup" in current_url:
                # エラーメッセージを全セレクタで探す
                err_msgs = []
                for err_sel in [
                    "[class*='error']", "[class*='Error']", "[role='alert']",
                    ".o-errorMessage", "[class*='invalid']", "p[class*='red']",
                ]:
                    err_el = page.query_selector(err_sel)
                    if err_el:
                        try:
                            msg = err_el.text_content().strip()
                            if msg:
                                err_msgs.append(msg)
                        except Exception:
                            pass
                err_text = " / ".join(err_msgs) if err_msgs else "不明なエラー"
                # ページHTML一部を出力してデバッグ
                html_chunk = page.content()
                print(f"  [note] ページHTML(3000-5500): {html_chunk[3000:5500]}")
                raise RuntimeError(
                    f"ログイン失敗: {err_text}\n"
                    "→ NOTE_EMAIL / NOTE_PASSWORD が正しいか確認してください"
                )

            # ⑦ Cookieを保存
            saved_cookies = context.cookies()
            print(f"  [note] Cookie取得: {len(saved_cookies)} 件")

        except PWTimeout as e:
            raise RuntimeError(f"Playwright タイムアウト: {e}")
        finally:
            browser.close()

    # ⑧ requestsセッションを構築
    session = requests.Session()
    session.headers.update({
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        ),
        "Accept":          "application/json, text/plain, */*",
        "Accept-Language": "ja-JP,ja;q=0.9",
        "Origin":          "https://note.com",
        "Referer":         "https://note.com/",
    })

    # CSRFトークンを Cookie から抽出して X-CSRFToken ヘッダーに設定
    csrf_token = ""
    for c in saved_cookies:
        session.cookies.set(c["name"], c["value"], domain=c.get("domain", "note.com"))
        if c["name"] == "_csrft_":
            csrf_token = c["value"]

    if csrf_token:
        session.headers["X-CSRFToken"] = csrf_token
        print(f"  [note] CSRFトークン設定: {csrf_token[:12]}...")
    else:
        print("  [note][WARN] CSRFトークン(_csrft_)が見つかりません")

    print("[OK] note.com ログイン成功（Playwright）")
    return session


def _post_via_playwright_fetch(cookies: list[dict], title: str, body: str) -> str | None:
    """
    Playwrightブラウザ内でfetch()を実行してnote.comに投稿する。
    ブラウザコンテキスト内でのfetchはCSRFトークンを自動処理できる。
    """
    from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

    print("  [note-pw] Playwrightブラウザ経由で投稿試行中...")

    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=True,
            args=["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
        )
        context = browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
            ),
            locale="ja-JP",
        )
        # Cookieをセット
        pw_cookies = []
        for c in cookies:
            domain = c.get("domain", "note.com")
            if not domain.startswith("."):
                domain = "." + domain if "note.com" in domain else domain
            pw_cookies.append({
                "name":   c.get("name", ""),
                "value":  c.get("value", ""),
                "domain": domain if "note.com" in domain else ".note.com",
                "path":   c.get("path", "/"),
            })
        if pw_cookies:
            context.add_cookies(pw_cookies)

        page = context.new_page()
        note_url = None

        try:
            # まずnote.comのトップを開いてセッション確立・CSRF取得
            page.goto("https://note.com/", wait_until="networkidle", timeout=20000)
            page.wait_for_timeout(1500)
            current_url = page.url
            print(f"  [note-pw] トップURL: {current_url}")

            # ブラウザ内fetchでAPI呼び出し（CSRFは自動）
            result = page.evaluate("""
                async ([title, body]) => {
                    // CSRFトークンを取得
                    const csrfMeta = document.querySelector('meta[name="csrf-token"]');
                    const csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';

                    // Cookieから_csrft_を取得
                    const csrfCookie = document.cookie
                        .split(';')
                        .map(c => c.trim())
                        .find(c => c.startsWith('_csrft_='));
                    const csrftValue = csrfCookie ? csrfCookie.split('=')[1] : csrfToken;

                    const headers = {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    };
                    if (csrftValue) headers['X-CSRFToken'] = csrftValue;

                    const payload = {
                        name: title,
                        body: body,
                        status: 'public',
                    };

                    // v1を試す
                    let resp = await fetch('/api/v1/text_notes', {
                        method: 'POST',
                        headers: headers,
                        credentials: 'include',
                        body: JSON.stringify(payload),
                    });

                    const text = await resp.text();
                    return {status: resp.status, body: text.substring(0, 500)};
                }
            """, [title, body])

            status = result.get("status", 0)
            body_text = result.get("body", "")
            print(f"  [note-pw] fetch結果: {status} / {body_text[:200]}")

            if status in (200, 201):
                try:
                    data = json.loads(body_text)
                    key = (
                        data.get("data", {}).get("key", "")
                        or data.get("data", {}).get("id", "")
                        or data.get("key", "")
                    )
                    note_url = f"https://note.com/n/{key}" if key else "https://note.com/"
                except Exception:
                    note_url = "https://note.com/"
                print(f"[OK] note投稿完了（Playwright fetch）: {note_url}")
            else:
                print(f"  [note-pw][WARN] fetch失敗 → UI経由で投稿試行")
                # フォールバック: Playwright UIで投稿
                note_url = _post_via_playwright_ui(page, title, body)

        except Exception as e:
            print(f"  [note-pw][WARN] エラー: {e}")
        finally:
            browser.close()

    return note_url


def _post_via_playwright_ui(page, title: str, body: str) -> str | None:
    """Playwright UIでnote.comのエディタを操作して記事を投稿する"""
    from playwright.sync_api import TimeoutError as PWTimeout
    try:
        print("  [note-ui] エディタページへ移動...")
        page.goto("https://note.com/notes/new", wait_until="networkidle", timeout=30000)
        page.wait_for_timeout(2000)

        if "login" in page.url:
            print("  [note-ui] ログインページにリダイレクト → セッション無効")
            return None

        # タイトル入力
        for sel in [
            '[data-placeholder*="タイトル"]', '[placeholder*="タイトル"]',
            'h1[contenteditable]', '.title', 'input[type="text"]',
        ]:
            try:
                el = page.wait_for_selector(sel, timeout=3000, state="visible")
                if el:
                    el.click()
                    page.wait_for_timeout(300)
                    page.keyboard.type(title[:80], delay=5)
                    print(f"  [note-ui] タイトル入力: {sel}")
                    break
            except Exception:
                continue

        page.keyboard.press("Tab")
        page.wait_for_timeout(500)

        # 本文 (最初の3000文字)
        body_short = body[:3000]
        for sel in [
            '.ProseMirror', '[contenteditable="true"]',
            '.body-editor', '.editor-body',
        ]:
            try:
                el = page.query_selector(sel)
                if el and el.is_visible():
                    el.click()
                    page.wait_for_timeout(300)
                    page.keyboard.type(body_short, delay=2)
                    print(f"  [note-ui] 本文入力: {sel}")
                    break
            except Exception:
                continue

        page.wait_for_timeout(1000)

        # 公開ボタン
        for sel in [
            'button:has-text("公開")', 'button:has-text("投稿する")',
            'button:has-text("publish")', '[data-testid*="publish"]',
        ]:
            try:
                page.click(sel, timeout=5000)
                page.wait_for_timeout(2000)
                print(f"  [note-ui] 公開クリック: {sel}")
                break
            except Exception:
                continue

        # 確認ダイアログ
        for sel in [
            'button:has-text("公開する")', 'button:has-text("送信")',
        ]:
            try:
                page.click(sel, timeout=4000)
                page.wait_for_timeout(3000)
                print(f"  [note-ui] 確認クリック: {sel}")
                break
            except Exception:
                continue

        final_url = page.url
        print(f"  [note-ui] 最終URL: {final_url}")
        if "/n/" in final_url or "/@" in final_url:
            print(f"[OK] note投稿完了（UI）: {final_url}")
            return final_url
        return None

    except Exception as e:
        print(f"  [note-ui][WARN] UIエラー: {e}")
        return None


def post_to_note(trend_data: dict[str, Any]) -> None:
    """画像生成→アップロード→ログイン→note.comに記事を投稿する"""
    email    = os.environ.get("NOTE_EMAIL", "")
    password = os.environ.get("NOTE_PASSWORD", "")

    if not email or not password:
        print("[SKIP] NOTE_EMAIL / NOTE_PASSWORD が未設定 → note投稿をスキップ")
        return

    # カテゴリ→ASCIIファイル名マッピング
    CAT_FILENAME = {
        "ペット用品": "pet", "アウトドア": "outdoor", "キッチン": "kitchen",
        "ビューティー": "beauty", "ベビー": "baby",
    }

    # ── 画像生成 & アップロード ──
    print("  [note] ヘッダー画像を生成中...")
    image_urls: dict[str, str] = {}
    try:
        header_bytes = generate_header_image()
        image_urls["header"] = upload_note_image(header_bytes, "header.png")
        print(f"  [note] ヘッダー: {image_urls['header']}")
    except Exception as e:
        print(f"  [note][WARN] ヘッダー画像スキップ: {e}")
        print(traceback.format_exc())

    try:
        summary_bytes = generate_summary_chart(trend_data)
        image_urls["summary"] = upload_note_image(summary_bytes, "summary.png")
        print(f"  [note] サマリーグラフ: {image_urls['summary']}")
    except Exception as e:
        print(f"  [note][WARN] サマリーグラフスキップ: {e}")
        print(traceback.format_exc())

    for cat, products in trend_data.items():
        try:
            chart_bytes = generate_category_chart(cat, products)
            if chart_bytes:
                key = f"chart_{cat}"
                # 日本語カテゴリ名→ASCII安全なファイル名
                ascii_name = CAT_FILENAME.get(cat, f"cat{list(trend_data.keys()).index(cat)}")
                image_urls[key] = upload_note_image(chart_bytes, f"chart_{ascii_name}.png")
                print(f"  [note] {cat}グラフ: {image_urls[key]}")
        except Exception as e:
            print(f"  [note][WARN] {cat}グラフスキップ: {e}")
            print(traceback.format_exc())

    # ── ログイン（Cookie優先 → Playwright fallback） ──
    session = _note_login_from_cookie()   # ① reCAPTCHA不要・推奨

    if session is None and email and password:
        # ② Cookie未設定の場合はPlaywrightで試みる（reCAPTCHAで失敗する可能性あり）
        print("  [note] NOTE_SESSION_COOKIE 未設定 → Playwrightでログイン試行")
        try:
            session = _note_login(email, password)
        except Exception as e:
            print(f"[WARN] noteログインエラー: {e}")

    if session is None:
        print(
            "[SKIP] note投稿をスキップしました。\n"
            "━━━━ note自動投稿を有効にする方法 ━━━━\n"
            "  1. note.com にブラウザでログイン\n"
            "  2. DevTools (F12) → Network タブを開く\n"
            "  3. note.com のいずれかのリクエストを選択\n"
            "  4. Request Headers の 'cookie:' の値を全てコピー\n"
            "  5. GitHub → Settings → Secrets → Actions →\n"
            "     NOTE_SESSION_COOKIE という名前で貼り付け保存\n"
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
        )
        return

    # ── 記事本文生成 ──
    article_body = build_note_article(trend_data, image_urls)
    title = f"【{ISO_WEEK}】Amazon FBA 今週の売れ筋トレンド完全版｜全5カテゴリTOP10"

    # ── セッション確認 & CSRFトークン取得 ──
    try:
        r = session.get("https://note.com/", timeout=15)
        print(f"  [note] GET note.com → {r.status_code}")
        # 全Cookieを表示（デバッグ）
        all_cookie_names = [c.name for c in session.cookies]
        print(f"  [note] 保有Cookie: {all_cookie_names}")
        # _csrft_ を探す
        csrf = None
        for c in session.cookies:
            if c.name == "_csrft_":
                csrf = c.value
                break
        if csrf:
            session.headers["X-CSRFToken"] = csrf
            print(f"  [note] CSRFトークン取得: {csrf[:12]}...")
        else:
            print("  [note][WARN] _csrft_ なし → CSRF不要かもしれない")
    except Exception as e:
        print(f"  [note][WARN] note.com GET失敗: {e}")

    # 認証確認（ログイン済みか）
    try:
        me = session.get("https://note.com/api/v2/users/current_user", timeout=10)
        print(f"  [note] 認証確認 → {me.status_code}: {me.text[:100]}")
    except Exception as e:
        print(f"  [note][WARN] 認証確認失敗: {e}")

    # ── 投稿（Playwright fetch → requests API フォールバック） ──

    # セッションCookieをリスト形式に変換してPlaywright用に渡す
    cookies_list = [
        {
            "name":   c.name,
            "value":  c.value,
            "domain": c.domain or "note.com",
            "path":   c.path or "/",
        }
        for c in session.cookies
    ]

    # 【優先】Playwrightブラウザ内fetchで投稿
    # ブラウザコンテキストからのfetchはCSRFトークンを自動処理できる
    if cookies_list:
        print("  [note] Playwright fetch経由で投稿試行中...")
        note_url = _post_via_playwright_fetch(cookies_list, title, article_body)
        if note_url:
            return  # 投稿成功

    # 【フォールバック】requests API（複数ペイロード形式を試す）
    print("  [note] Playwright fetch失敗 → requests API フォールバック")
    hashtags = ["Amazon", "FBA", "せどり", "副業", "物販", "Amazonせどり", "副業月収"]

    # note.com API v1 が受け付けるフォーマットを複数試す
    payload_candidates = [
        # 形式1: status="public" + hashtag_note_publishes_attributes
        {
            "name":   title,
            "body":   article_body,
            "status": "public",
            "hashtag_note_publishes_attributes": [
                {"hashtag_name": t} for t in hashtags
            ],
        },
        # 形式2: status="public" のみ（ハッシュタグなし）
        {
            "name":   title,
            "body":   article_body,
            "status": "public",
        },
        # 形式3: text_note ラッパー
        {
            "text_note": {
                "name":   title,
                "body":   article_body,
                "status": "public",
            }
        },
        # 形式4: draft=false
        {
            "name":   title,
            "body":   article_body,
            "draft":  False,
        },
    ]

    posted = False
    for payload in payload_candidates:
        if posted:
            break
        resp = None
        for endpoint in [
            "https://note.com/api/v1/text_notes",
            "https://note.com/api/v2/text_notes",
        ]:
            try:
                resp = session.post(endpoint, json=payload, timeout=30)
                print(f"  [note] POST {endpoint} → {resp.status_code}")
                if resp.status_code in (200, 201):
                    data = resp.json()
                    note_url = (
                        data.get("data", {}).get("noteUrl", "")
                        or data.get("data", {}).get("note_url", "")
                        or data.get("noteUrl", "")
                        or data.get("data", {}).get("key", "")
                    )
                    if note_url and not note_url.startswith("http"):
                        note_url = f"https://note.com/n/{note_url}"
                    print(f"[OK] note投稿完了: {note_url or '(URL取得失敗)'}")
                    posted = True
                    break
                elif resp.status_code == 404:
                    continue
                elif resp.status_code == 422:
                    print(f"  [note] 422エラー詳細: {resp.text[:500]}")
                    break  # 次のペイロード形式を試す
                else:
                    print(f"[WARN] note投稿失敗 ({resp.status_code}): {resp.text[:300]}")
                    break
            except Exception as e:
                print(f"[WARN] note投稿エラー ({endpoint}): {e}")

    if not posted:
        print("[WARN] 全ペイロード形式で投稿失敗。note.com APIの仕様が変更された可能性があります。")


# ────────────────────────────────────────────
# メイン（RUN_MODE で分岐）
#   report : 会員向けPDF生成・メール配信のみ
#   note   : Amazonデータ収集・note投稿のみ
#   all    : 両方（デフォルト）
# ────────────────────────────────────────────
if __name__ == "__main__":
    RUN_MODE = os.environ.get("RUN_MODE", "all")
    print(f"=== FBAトレンドレーダー [{RUN_MODE.upper()}] {ISO_WEEK} ===")

    print("[データ収集] Amazonベストセラーデータを取得中...")
    trends = build_trend_data()
    with open(os.path.join(REPORT_DIR, f"trends_{ISO_WEEK}.json"), "w", encoding="utf-8") as f:
        json.dump(trends, f, ensure_ascii=False, indent=2)
    total = sum(len(v) for v in trends.values())
    print(f"          → {total} 商品を収集")

    if RUN_MODE in ("report", "all"):
        print("\n[REPORT] PDFレポート生成中...")
        pdf_path = generate_pdf(trends)

        print("[REPORT] Supabaseにアップロード中...")
        storage_path = upload_to_supabase(pdf_path)
        save_report_record(storage_path)
        save_trend_items(trends)

        print("[REPORT] 会員リスト取得中...")
        emails = get_active_members()
        print(f"       → {len(emails)} 名にメール送信")
        send_report_emails(emails)

    if RUN_MODE in ("note", "all"):
        print("\n[NOTE] note.com に記事を自動投稿中...")
        post_to_note(trends)

        print("\n[INSTAGRAM] Instagram投稿素材を生成中...")
        try:
            from generate_instagram import generate_instagram_content
            generate_instagram_content(trends)
        except Exception as e:
            import traceback as _tb
            print(f"[WARN] Instagram生成エラー: {e}")
            print(_tb.format_exc())

    print("\n=== 完了 ===")

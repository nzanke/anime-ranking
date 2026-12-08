"""公開中のページを Playwright で開き、読み込む量と時間を測る。使い方: python tools/measure.py <before|after>
各ページをキャッシュなしで5回開き、中央値を取る。読み込んだものは種類ごとに合計する。"""
import asyncio, statistics, sys, datetime, collections
from playwright.async_api import async_playwright
BASE = 'https://nzanke.github.io/anime-ranking/'
PAGES = {'一覧': ('', "document.querySelectorAll('.g tbody tr').length > 0"),
         '推移・比較': ('#trend', "typeof Chart !== 'undefined' && document.querySelectorAll('#sel span b').length > 0")}
def kind(u):
    if 'nzanke.github.io' in u: return '自前（HTML・JS・CSS・データ）' if not u.split('?')[0].endswith(('.webp', '.jpg', '.png')) else '画像（自前）'
    if 'chart.js' in u or 'jsdelivr' in u: return 'グラフ部品（Chart.js）'
    if 'anilist' in u: return '画像（AniList）'
    if 'fonts.g' in u: return '書体（Google Fonts）'
    if 'goatcounter' in u or 'zgo.at' in u: return '閲覧数計測（GoatCounter）'
    return 'その他'
async def one(b, path, ready):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = await ctx.new_page(); sizes = []
    async def on_resp(r):
        try:
            s = await r.request.sizes(); sizes.append((r.url, s['responseBodySize'] + s['responseHeadersSize']))
        except Exception: pass
    pg.on('response', lambda r: asyncio.ensure_future(on_resp(r)))
    await pg.goto(BASE + '?nocache=' + str(datetime.datetime.now().timestamp()) + path, wait_until='commit')
    await pg.wait_for_function(ready, timeout=60000); t_ready = await pg.evaluate('performance.now()')
    await pg.wait_for_load_state('networkidle'); t_all = await pg.evaluate('performance.now()')
    await asyncio.sleep(1); await ctx.close()
    return t_ready, t_all, sizes
async def main():
    tag = sys.argv[1] if len(sys.argv) > 1 else 'now'
    out = [f'測定 {datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))):%Y-%m-%d %H:%M} JST（{tag}）・GitHub Actions 上の Chromium、スマホ幅390px・キャッシュなし・各5回の中央値', '']
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, (path, ready) in PAGES.items():
            runs = [await one(b, path, ready) for _ in range(5)]
            by = collections.Counter(); files = collections.Counter()
            for u, n in runs[0][2]: by[kind(u)] += n; files[kind(u)] += 1
            total = sum(by.values())
            out.append(f'■ {name}')
            out.append(f'  表が出るまで（中央値）　{statistics.median(r[0] for r in runs):7.0f} ms')
            out.append(f'  通信が落ち着くまで　　　{statistics.median(r[1] for r in runs):7.0f} ms')
            out.append(f'  読み込む量（転送）合計　{total/1024:7.1f} KB　（10Mbps での転送の目安 {total*8/10e6:.2f} 秒・計算値）')
            for k, n in by.most_common(): out.append(f'    {k:24s} {n/1024:8.1f} KB　{files[k]}件')
            out.append('')
        await b.close()
    txt = '\n'.join(out); print(txt)
    open(f'tools/measure-{datetime.date.today()}-{tag}.txt', 'w', encoding='utf-8').write(txt + '\n')
asyncio.run(main())

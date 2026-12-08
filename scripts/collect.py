"""GitHub Actions で取れるサービスのランキングを取得して data/daily/日付/サービス.json に保存する"""
import json, os, re, sys, asyncio, datetime, urllib.request
JST = datetime.timezone(datetime.timedelta(hours=9))
NOW = datetime.datetime.now(JST)
# 21時台に取る決まり。実行が遅れて日付をまたいだら（朝6時前）前日の分として記録する
DATE = (NOW - datetime.timedelta(days=1) if NOW.hour < 6 else NOW).strftime('%Y-%m-%d')
SV = json.load(open('scripts/services.json', encoding='utf-8'))
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

def save(svc, titles, extra=None):
    titles = [t.strip() for t in titles if t and t.strip()]
    if not titles:
        print(f'[{svc}] 0件（保存しない）'); return
    d = f'data/daily/{DATE}'; os.makedirs(d, exist_ok=True)
    if NOW.hour < 6 and os.path.exists(f'{d}/{svc}.json'):   # 0時を過ぎた回は、前の回（24時前）の記録を残す
        print(f'[{svc}] 0時を過ぎた回なので、24時前の記録を残して上書きしない'); return
    rec = {'service': svc, 'date': DATE, 'fetched_at': NOW.isoformat(timespec='minutes'), 'via': 'github',
           'items': [{'rank': i + 1, 'title': t} for i, t in enumerate(titles)]}
    if extra: rec.update(extra)
    json.dump(rec, open(f'{d}/{svc}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'[{svc}] {len(titles)}件  1位: {titles[0]}')

def lines(text):
    return [l.strip() for l in text.split('\n') if l.strip()]

def after_numbers(ls, fmt):
    """「1」「2」…（fmt で書式）という行の次の行を順位順に拾う"""
    out, n = [], 1
    for i, l in enumerate(ls[:-1]):
        if l == fmt.format(n):
            out.append(ls[i + 1]); n += 1
    return out

def danime():
    url = ('https://animestore.docomo.ne.jp/animestore/rest/WS000122?rankingType=01&needScene=0'
           '&length=30&vodTypeList=svod_tvod')
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    d = json.load(urllib.request.urlopen(req, timeout=30))
    save('danime', [w['workInfo']['workTitle'] for w in d['data']['workList']])

def dmm():
    # ページは海外から締め出されるが、ページが使うデータ窓口（GraphQL）には届く。アニメはカテゴリ15
    q = {'operationName': 'FetchVideoRankings',
         'variables': {'device': 'BROWSER', 'rankingType': 'VIEW_COUNT', 'term': 'DAILY', 'category': '15', 'first': 30},
         'query': 'query FetchVideoRankings($device: Device!, $term: VideoRankingTerm!, $rankingType: VideoRankingType, $category: ID, $first: Int) '
                  '{ videoRankings(device: $device, term: $term, rankingType: $rankingType, category: $category, first: $first) '
                  '{ edges { node { rank video { titleName seasonName } } } } }'}
    req = urllib.request.Request('https://api.tv.dmm.com/graphql', data=json.dumps(q).encode(), method='POST',
                                 headers={'User-Agent': UA, 'Content-Type': 'application/json', 'Origin': 'https://tv.dmm.com'})
    d = json.load(urllib.request.urlopen(req, timeout=30))
    edges = sorted(d['data']['videoRankings']['edges'], key=lambda e: e['node']['rank'])
    def title(v):
        t, sn = v['titleName'], (v.get('seasonName') or '')
        return t if not sn or sn == t else f'{t} {sn}'
    save('dmm', [title(e['node']['video']) for e in edges])

def parse_hulu(t):
    ls = lines(t)
    if '今月の人気順' in ls: ls = ls[ls.index('今月の人気順') + 1:]
    return after_numbers(ls, '{}')[:30]

def parse_nico(t):
    ls = lines(t)
    if 'アニメランキング' in ls: ls = ls[ls.index('アニメランキング'):]
    return after_numbers(ls, '{}位')[:30]

def parse_tver(t):
    ls, out = lines(t), []
    for i, l in enumerate(ls):
        if re.match(r'^\d{1,2}/\d{1,2}\(.\)放送', l) and i >= 1:
            s = ls[i - 1]
            if s not in out: out.append(s)
    return out[:30]

def parse_prime(t):
    ls = lines(t)
    i = next((k for k, l in enumerate(ls) if 'トップ10' in l and '日本' in l), None)
    if i is None: return []
    return after_numbers(ls[i:i + 80], '{}')[:10]

UNEXT_JS = open('chrome/extract.js', encoding='utf-8').read().split('unext: async () => {')[1].rsplit('},', 1)[0]

PRIME_JS = '''() => {
  const heads = [...document.querySelectorAll('[data-testid="carousel-title"]')].map(e => e.textContent.trim());
  const h = [...document.querySelectorAll('[data-testid="carousel-title"]')].find(e => /トップ10|TOP10|Top 10/i.test(e.textContent));
  let items = [];
  if (h) {
    let c = h; for (let i = 0; i < 8 && c; i++) { if (c.querySelectorAll('[data-testid="card"]').length >= 5) break; c = c.parentElement; }
    c.querySelectorAll('[data-testid="card"]').forEach(card => {
      const a = card.querySelector('a[aria-label]'); const img = card.querySelector('img[alt]');
      const t = ((a && a.getAttribute('aria-label')) || (img && img.alt) || '').trim();
      if (t && !items.includes(t)) items.push(t);
    });
  }
  return { heads, items: items.slice(0, 10) };
}'''

# prime：「TV番組トップ10（日本）」はログイン時だけ表示され、ログインなしでは全列を読み込んでも出ない（2026-12確認）ので外している。
PAGES = {'unext': None, 'hulu': parse_hulu, 'nico': parse_nico, 'tver': parse_tver}

async def render():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(locale='ja-JP', timezone_id='Asia/Tokyo', user_agent=UA, viewport={'width': 1280, 'height': 1600})
        os.makedirs('debug', exist_ok=True)
        for svc, parser in PAGES.items():
            pg = await ctx.new_page()
            try:
                await pg.goto(SV[svc]['url'], timeout=60000, wait_until='domcontentloaded')
                await pg.wait_for_timeout(7000)
                if parser is not None:
                    for _ in range(6):
                        await pg.mouse.wheel(0, 2500); await pg.wait_for_timeout(1200)
                if parser == 'prime':   # 列が増えなくなるまでスクロールして「トップ10」の列を探す
                    last = 0
                    for _ in range(40):
                        await pg.mouse.wheel(0, 3000); await pg.wait_for_timeout(1500)
                        h = await pg.evaluate('document.body.scrollHeight')
                        if h == last: break
                        last = h
                    info = await pg.evaluate(PRIME_JS)
                    open('debug/prime_carousels.txt', 'w', encoding='utf-8').write('\n'.join(info['heads']))
                    save(svc, info['items'])
                    continue
                if parser is None:   # U-NEXT は見えている分だけ描くので、スクロールしながら拾う
                    save(svc, await pg.evaluate('async () => {' + UNEXT_JS + '}'))
                    continue
                t = await pg.inner_text('body')
                open(f'debug/{svc}.txt', 'w', encoding='utf-8').write(t[:60000])
                save(svc, parser(t))
            except Exception as e:
                print(f'[{svc}] 失敗: {e}'[:300])
            await pg.close()
        await b.close()

if __name__ == '__main__':
    # 記録するのは夕方〜夜（17:00〜23:59）に動いた分だけ。GitHub の定時実行が何時間も遅れて朝や昼に動いた分は保存しない
    if not 17 <= NOW.hour < 22:   # 記録するのは17時〜21時59分に動いた分だけ（遅れた実行で21時台の記録を上書きしない）
        print(f'{NOW:%H:%M} は記録する時間帯（17時〜21時59分）の外なので何もしない'); sys.exit(0)
    for f in (danime, dmm):
        try: f()
        except Exception as e: print(f'[{f.__name__}] 失敗:', e)
    asyncio.run(render())

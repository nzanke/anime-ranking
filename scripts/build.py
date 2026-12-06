"""data/daily/*/*.json をまとめ、作品名の表記ゆれを寄せて docs/data.json を作る"""
import json, glob, os, re, unicodedata
SV = json.load(open('scripts/services.json', encoding='utf-8'))
ALIAS = json.load(open('scripts/aliases.json', encoding='utf-8')) if os.path.exists('scripts/aliases.json') else {}
MIXED = {'netflix', 'prime'}  # アニメ以外も混じるランキング

KANJI = {c: i + 1 for i, c in enumerate('一二三四五六七八九十')}
def key(title):
    s = unicodedata.normalize('NFKC', title)
    s = re.sub(r'【[^】]*】|\[[^\]]*\]|\([^)]*\)', '', s)              # 【規制解除版】(第4期) など
    s = re.sub(r'\s*[~〜～].*$', '', s)                                 # ～長い副題～ 以降
    s = re.sub(r'(?i)(第\s*[0-9一二三四五六七八九十]+\s*(期|シリーズ|クール|部)|season\s*\d+|\d+(st|nd|rd|th)\s*season|シーズン\s*\d+|part\s*\d+)', '', s)
    s = re.sub(r'[\s・.。、,!?:;\'"「」『』\-ー―‐★☆♪#＃/]', '', s).lower()
    return ALIAS.get(s, s)

COVERS = 'scripts/covers.json'   # {作品の鍵: {"cover": 表紙URL, "face": 主人公の画像URL} か null}。手で直してもよい（null は「探したが見つからない」）
def covers(works):
    import urllib.request, time
    cache = json.load(open(COVERS, encoding='utf-8')) if os.path.exists(COVERS) else {}
    q = 'query($s:String){Page(perPage:5){media(search:$s,type:ANIME,sort:SEARCH_MATCH){title{native romaji}coverImage{medium}bannerImage characters(role:MAIN,perPage:1,sort:[ROLE,RELEVANCE,ID]){nodes{image{medium}}}}}}'
    asked = 0
    def ask(name):
        req = urllib.request.Request('https://graphql.anilist.co', method='POST',
            data=json.dumps({'query': q, 'variables': {'s': name}}).encode(),
            headers={'Content-Type': 'application/json', 'Accept': 'application/json',
                     'User-Agent': 'anime-ranking/1.0 (+https://nzanke.github.io/anime-ranking/)'})
        return json.load(urllib.request.urlopen(req, timeout=20))['data']['Page']['media']
    def pick(ms, k):
        return next((m for m in ms if key(m['title'].get('native') or '') == k), None) \
            or next((m for m in ms if len(k) >= 6 and key(m['title'].get('native') or '')[:6] == k[:6]), None)
    for k, name in works.items():
        if (k in cache and (cache[k] is None or 'banner' in cache[k])) or asked >= 80: continue   # バナー未取得の古い形は引き直す
        try:
            hit = pick(ask(name), k)
            short = name.split(' ')[0].split('　')[0]
            if not hit and short != name:                 # 長い題名は空白の前だけで引き直す
                time.sleep(0.8); hit = pick(ask(short), key(short))
        except Exception as e:
            print('AniList に届かない:', str(e)[:80]); break   # 作業環境や回数制限で止まったら、残りは次回
        asked += 1
        if hit:
            ch = (hit.get('characters') or {}).get('nodes') or []
            cache[k] = {'cover': hit['coverImage']['medium'], 'banner': hit.get('bannerImage'), 'face': (ch[0]['image']['medium'] if ch and ch[0].get('image') else None)}
        else:
            cache[k] = None
        time.sleep(0.8)
    json.dump(cache, open(COVERS, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)
    if asked: print(f'AniList に {asked} 件問い合わせ（画像あり {sum(1 for v in cache.values() if v)} 件）')
    out = {}
    for k, v in cache.items():
        if k not in works or not v: continue
        if isinstance(v, str): out[k] = {'cover': v}
        else: out[k] = {x: y for x, y in v.items() if y}
    return out

SHORT_AUTO = 'scripts/short_names_auto.json'   # ウィキペディアから自動で拾った略称（null は見つからない）
SHORT_MANUAL = 'scripts/short_names.json'      # 手で決めた略称 {作品名か鍵: 略称}。こちらが優先
def short_names(works):
    import urllib.request, urllib.parse, time
    auto = json.load(open(SHORT_AUTO, encoding='utf-8')) if os.path.exists(SHORT_AUTO) else {}
    manual = json.load(open(SHORT_MANUAL, encoding='utf-8')) if os.path.exists(SHORT_MANUAL) else {}
    asked = 0
    for k, name in works.items():
        if k in auto or asked >= 100: continue
        url = 'https://ja.wikipedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'prop': 'extracts', 'exintro': 1,
              'explaintext': 1, 'redirects': 1, 'format': 'json', 'titles': name})
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'anime-ranking/1.0 (+https://nzanke.github.io/anime-ranking/)'})
            pages = json.load(urllib.request.urlopen(req, timeout=20))['query']['pages']
        except Exception as e:
            print('ウィキペディアに届かない:', str(e)[:80]); break
        asked += 1
        text = ' '.join((p.get('extract') or '') for p in pages.values())
        m = re.search(r'(?:略称|通称|略して)(?:は|として)?[「『]([^」』]{1,15})[」』]', text)
        auto[k] = m.group(1).strip() if m else None
        time.sleep(0.3)
    json.dump(auto, open(SHORT_AUTO, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)
    if asked: print(f'ウィキペディアに {asked} 件問い合わせ（略称あり {sum(1 for v in auto.values() if v)} 件）')
    out = {k: v for k, v in auto.items() if v and k in works}
    for n, v in manual.items():
        k = n if n in works else key(n)
        if k in works: out[k] = v
    return out

def main():
    recs = []
    for f in sorted(glob.glob('data/daily/*/*.json')):
        r = json.load(open(f, encoding='utf-8'))
        if r['service'] in SV: recs.append(r)
    names, seen = {}, {}
    def reg(t):
        k = key(t)
        if k: names.setdefault(k, []).append(t)
        return k
    # アニメ専門サービスで一度でも出た作品の鍵（Netflix・Primeの絞り込み用）
    for r in recs:
        if r['service'] not in MIXED:
            for it in r['items']: seen[reg(it['title'])] = 1
    # Netflix独占などほかに出ないアニメは scripts/anime_extra.json に作品名を書いておく
    if os.path.exists('scripts/anime_extra.json'):
        for t in json.load(open('scripts/anime_extra.json', encoding='utf-8')): seen[key(t)] = 1
    lists = {}
    for r in recs:
        out = []
        for it in r['items']:
            k = key(it['title'])
            if r['service'] in MIXED and k not in seen:
                out.append(None); continue        # アニメ以外は空き枠にして、元の順位を保つ
            reg(it['title'])
            if k and k not in out: out.append(k)   # 同じ作品の別シーズンは上の順位だけ残す
            elif r['service'] in MIXED: out.append(None)
        while out and out[-1] is None: out.pop()
        lists.setdefault(r['date'], {})[r['service']] = out
    works = {}
    for k, ts in names.items():
        works[k] = min(set(ts), key=lambda t: (len(t), ts.count(t) * -1))  # 一番短い表記を代表名に
    data = {'services': {k: v['name'] for k, v in SV.items()}, 'dates': sorted(lists), 'works': works, 'lists': lists, 'covers': covers(works), 'short': short_names(works)}
    os.makedirs('docs', exist_ok=True)
    json.dump(data, open('docs/data.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(lists)}日分・{len(works)}作品')

if __name__ == '__main__':
    main()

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
    # 横長画像のない作品は、縦長の表紙（大きいサイズ）を取り直して、上の方を横長に切り出す
    xl_q = 'query($s:String){Page(perPage:5){media(search:$s,type:ANIME,sort:SEARCH_MATCH){title{native romaji}coverImage{extraLarge}}}}'
    asked_xl = 0
    for k, v in cache.items():
        if k not in works or not isinstance(v, dict) or v.get('banner') or 'coverXL' in v or asked_xl >= 30: continue
        try:
            req = urllib.request.Request('https://graphql.anilist.co', method='POST',
                data=json.dumps({'query': xl_q, 'variables': {'s': works[k]}}).encode(),
                headers={'Content-Type': 'application/json', 'Accept': 'application/json',
                         'User-Agent': 'anime-ranking/1.0 (+https://nzanke.github.io/anime-ranking/)'})
            ms = json.load(urllib.request.urlopen(req, timeout=20))['data']['Page']['media']
        except Exception as e:
            print('AniList に届かない:', str(e)[:80]); break
        asked_xl += 1
        hit = pick(ms, k) or (pick(ms, key(works[k].split(' ')[0])) if ' ' in works[k] else None)
        v['coverXL'] = hit['coverImage']['extraLarge'] if hit else None
        time.sleep(0.8)
    json.dump(cache, open(COVERS, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)
    crop = json.load(open(COVER_CROP, encoding='utf-8')) if os.path.exists(COVER_CROP) else {}
    out = {}
    for k, v in cache.items():
        if k not in works or not isinstance(v, dict): continue
        if v.get('banner'): out[k] = small_banner(v['banner'])
        elif v.get('coverXL'): out[k] = small_banner(v['coverXL'], centering=(0.5, crop.get(works[k], crop.get(k, 0.22))))
    return out

COVER_CROP = 'scripts/cover_crop.json'   # 表紙から切り出す高さ {作品名: 0〜1（0=いちばん上）}。既定は0.22
def small_banner(url, centering=(0.5, 0.35)):
    """AniList の横長画像（横1900px前後）を 480x150 の WebP に縮めて docs/img/ に置く。作れないときは元の URL のまま"""
    import hashlib, io, urllib.request
    name = 'img/' + hashlib.sha1((url + ('' if centering == (0.5, 0.35) else str(centering))).encode()).hexdigest()[:12] + '.webp'
    path = 'docs/' + name
    if os.path.exists(path): return name
    try:
        from PIL import Image, ImageOps
        req = urllib.request.Request(url, headers={'User-Agent': 'anime-ranking/1.0 (+https://nzanke.github.io/anime-ranking/)'})
        im = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read())).convert('RGB')
        im = ImageOps.fit(im, (480, 150), method=Image.LANCZOS, centering=centering)
        os.makedirs('docs/img', exist_ok=True); im.save(path, 'WEBP', quality=68, method=6)
        return name
    except Exception as e:
        print('横長画像を縮められない:', str(e)[:80]); return url

SHORT_MANUAL = 'scripts/short_names.json'      # 略称は手で決める {正式名: 略称}（自動取得はしない）
def short_names(works):
    manual = json.load(open(SHORT_MANUAL, encoding='utf-8')) if os.path.exists(SHORT_MANUAL) else {}
    out = {}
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

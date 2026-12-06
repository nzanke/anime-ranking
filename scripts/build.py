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
    data = {'services': {k: v['name'] for k, v in SV.items()}, 'dates': sorted(lists), 'works': works, 'lists': lists}
    os.makedirs('docs', exist_ok=True)
    json.dump(data, open('docs/data.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(lists)}日分・{len(works)}作品')

if __name__ == '__main__':
    main()

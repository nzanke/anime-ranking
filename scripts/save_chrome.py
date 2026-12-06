"""Chrome で読んだ結果を保存する。使い方: python3 scripts/save_chrome.py サービス名 '["作品1","作品2",...]'"""
import json, os, sys, datetime
JST = datetime.timezone(datetime.timedelta(hours=9)); now = datetime.datetime.now(JST)
late = now.hour < 6
if late: now -= datetime.timedelta(days=1)   # 日付をまたいだら前日の分として記録
svc, titles = sys.argv[1], [t.strip() for t in json.loads(sys.argv[2]) if t.strip()]
if not titles: sys.exit(f'[{svc}] 0件なので保存しない')
d = f'data/daily/{now:%Y-%m-%d}'; os.makedirs(d, exist_ok=True)
if late and os.path.exists(f'{d}/{svc}.json'): sys.exit(f'[{svc}] 0時を過ぎたので、24時前の記録を残して上書きしない')
json.dump({'service': svc, 'date': f'{now:%Y-%m-%d}', 'fetched_at': now.isoformat(timespec='minutes'), 'via': 'chrome',
           'items': [{'rank': i + 1, 'title': t} for i, t in enumerate(titles)]},
          open(f'{d}/{svc}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'[{svc}] {len(titles)}件 保存  1位: {titles[0]}')

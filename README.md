# アニメ配信デイリーランキング

各配信サービスのアニメのデイリーランキングを毎日記録するサイト（GitHub Pages：`docs/`）。

- GitHub Actions（毎日 17:07〜21:07 JST に30分ごと、最後の回が残る、`.github/workflows/collect.yml`）：dアニメストア・U-NEXT・Prime Video・Hulu・TVer・ニコニコ
- ユーザーの Chrome（予約タスク）：Netflix・ABEMA・DMM TV（`chrome/extract.js` の手順で読み、`scripts/save_chrome.py` で保存）
- `data/daily/日付/サービス.json` が元データ、`scripts/build.py` が `docs/data.json` を作る
- 表記ゆれの手動まとめ：`scripts/aliases.json`（{"寄せたい鍵": "寄せ先の鍵"}）
- Netflix・Prime のアニメ判定に足す作品：`scripts/anime_extra.json`

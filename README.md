# アニメ配信デイリーランキング

各配信サービスのアニメのデイリーランキングを毎日記録するサイト（GitHub Pages：`docs/`）。

- GitHub Actions（毎日 17:07〜21:07 JST に30分ごと、最後の回が残る、`.github/workflows/collect.yml`）：dアニメストア・U-NEXT・Prime Video・Hulu・TVer・ニコニコ
- ユーザーの Chrome に入れた自作拡張機能（`extension/`、毎日21:10、やり直し21:40・22:10・22:40）：Netflix・ABEMA・DMM TV・Prime Video。GitHub の contents API で data/daily に直接保存し、build.yml が docs/data.json を作り直す
- `chrome/extract.js`・`scripts/save_chrome.py` は Claude の予約タスクで取っていたときの旧方式（予備）
- `data/daily/日付/サービス.json` が元データ、`scripts/build.py` が `docs/data.json` を作る
- 表記ゆれの手動まとめ：`scripts/aliases.json`（{"寄せたい鍵": "寄せ先の鍵"}）
- Netflix・Prime のアニメ判定に足す作品：`scripts/anime_extra.json`

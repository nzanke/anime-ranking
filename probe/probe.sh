#!/bin/bash
mkdir -p probe/out; : > probe/out/summary.tsv
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
while read -r name url; do
  r=$(curl -sL --compressed -m 30 -A "$UA" -H 'Accept-Language: ja-JP,ja;q=0.9' -H 'X-Frontend-Id: 6' -o "probe/out/$name.html" -w '%{http_code}\t%{url_effective}\t%{size_download}' "$url")
  head -c 400000 "probe/out/$name.html" > t && mv t "probe/out/$name.html"
  echo -e "$name\t$r" >> probe/out/summary.tsv
done < probe/urls.txt

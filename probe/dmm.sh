#!/bin/bash
mkdir -p probe/out; : > probe/out/dmm.txt
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
for u in https://api.tv.dmm.com/graphql https://api.tv.dmm.com/; do
  echo "== POST $u" >> probe/out/dmm.txt
  curl -s -m 20 -A "$UA" -H 'Content-Type: application/json' -H 'Origin: https://tv.dmm.com' -X POST -d '{"query":"{__typename}"}' -w '\nHTTP %{http_code}\n' "$u" | head -c 800 >> probe/out/dmm.txt
done
echo "== GET page" >> probe/out/dmm.txt
curl -s -m 20 -A "$UA" -o /dev/null -w 'HTTP %{http_code} %{url_effective}\n' -L 'https://tv.dmm.com/vod/ranking/?category=15' >> probe/out/dmm.txt

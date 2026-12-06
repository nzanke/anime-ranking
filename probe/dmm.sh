#!/bin/bash
mkdir -p probe/out
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
Q='{"query":"{ __schema { queryType { fields { name args { name type { name kind ofType { name kind } } } type { name kind ofType { name kind } } } } } }"}'
curl -s -m 30 -A "$UA" -H 'Content-Type: application/json' -H 'Origin: https://tv.dmm.com' -X POST -d "$Q" https://api.tv.dmm.com/graphql > probe/out/dmm_schema.json
head -c 300 probe/out/dmm_schema.json > probe/out/dmm.txt

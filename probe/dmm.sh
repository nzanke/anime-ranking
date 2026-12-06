#!/bin/bash
mkdir -p probe/out
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
Q='{"operationName":"FetchVideoRankings","variables":{"device":"BROWSER","rankingType":"VIEW_COUNT","term":"DAILY","category":"15","first":30},"query":"query FetchVideoRankings($device: Device!, $term: VideoRankingTerm!, $rankingType: VideoRankingType, $category: ID, $first: Int) { videoRankings(device: $device, term: $term, rankingType: $rankingType, category: $category, first: $first) { edges { node { rank video { ... on VideoSeries { titleName seasonName } ... on VideoLegacySeries { titleName seasonName } ... on VideoSpotLiveSeries { titleName } ... on VideoShortSeries { titleName } } } } } }"}'
curl -s -m 30 -A "$UA" -H 'Content-Type: application/json' -H 'Origin: https://tv.dmm.com' -X POST -d "$Q" https://api.tv.dmm.com/graphql > probe/out/dmm_rank.json

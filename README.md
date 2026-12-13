# 1322 Signal Observatory

Delivery speed for 1322's real-time monitoring feeds, in one machine-readable place.

- **X (Twitter): 150-250ms, measured daily**, from publication on X to the 1322 WebSocket.
- **Selected X Ultimate accounts: ~100ms average**, also measured daily.
- **Truth Social @realDonaldTrump and @WhiteHouse priority lanes: ~50ms average from the moment a post goes public.** Regular Truth Social lanes run 150-250ms.
- **Instagram: ~350ms median** on tracked public accounts: posts, Stories, Reels and carousels.
- **Binance Square, YouTube uploads and Shorts, News articles, and TikTok uploads, reposts and go-lives: sub-second.** A TikTok live end and a YouTube removal follow once confirmed. **FOMO: within seconds.**

Every source streams on its own WebSocket endpoint and key, with REST to manage the tracked list.

| Lane | Delivery | Clock | Scope |
| --- | --- | --- | --- |
| X Standard | 150-250 ms, measured daily | Publication on X to the 1322 WebSocket | Tracked public X accounts |
| X Ultimate | ~100 ms average, measured daily | Publication on X to the 1322 WebSocket | Selected accounts, set up by the 1322 team |
| Truth Priority | ~50 ms average | Post goes public on Truth Social to the 1322 WebSocket | Dedicated @realDonaldTrump and @WhiteHouse lanes |
| Truth Standard | 150-250 ms | Post goes public on Truth Social to the 1322 WebSocket | Any tracked public Truth Social account |
| Instagram Standard | ~350 ms median | Publication to the 1322 WebSocket | Tracked public Instagram accounts |

## Why Truth Social is clocked from the moment a post goes public

Truth Social's own post timestamp can be earlier than the moment the post actually becomes public, and that gap varies from post to post. Timing from the stamp would measure Truth Social's release step, not delivery. 1322 times each truth from the moment it is publicly visible, the first moment anyone outside Truth Social can act on it, to its arrival on the 1322 WebSocket.

## Trump's truths without a Truth API contract

Trump Media's Truth API is a licensed feed for institutional customers covering "certain top Truth Social accounts", with no public sign-up. Trump Media's interim CEO said contracts generally run $60,000-$100,000 a month (CBS News, 2026-08-12). 1322 tracks any public Truth Social account from $300 a month for 5 accounts, with the @realDonaldTrump and @WhiteHouse priority lanes at ~50ms average. 1322 neither sells nor resells Truth API.

## Data

- Speed page: https://1322.io/speed
- JSON: https://1322.io/speed/data
- CSV: https://1322.io/speed/data?format=csv

```
curl -s https://1322.io/speed/data
curl -s "https://1322.io/speed/data?format=csv"
```

Each entry in `claims` carries `platform`, `lane`, `claim`, `scope`, `basis` (`range`, `average` or `median`) and the figure in milliseconds (`minMs`/`maxMs`, `averageMs` or `medianMs`). The X lanes also carry `"measurementType": "measured-daily"`.

## Check X delivery on your own servers

X embeds each post's creation time, to the millisecond, in the tweet id. Decode it and compare it with the moment the event reaches your consumer:

```python
import time

def x_created_ms(tweet_id: str) -> int:
    return (int(tweet_id) >> 22) + 1288834974657

def delivery_ms(tweet_id: str) -> int:
    return int(time.time() * 1000) - x_created_ms(tweet_id)
```

A retweet or quote has its own id, so the decode times the retweet or quote itself. Your own network distance from the 1322 WebSocket adds its own time.

### Runnable client-side benchmark scripts

This repository includes ready-to-run verifiers that connect to your own 1322 X WebSocket (`normal` or `ultimate` lane) and print `min`, `p25`, `p50`, `p75`, `p95`, `p99`, and `max` latency directly from X's Snowflake timestamps (with optional JSON/CSV export). Make sure your host clock is NTP-synced before running.

**Node.js 22+ (zero dependencies):**

```bash
X_API_KEY="your_1322_x_api_key" DURATION_SEC=300 OUT_JSON=bench.json node benchmark-x.mjs

# X Ultimate selected accounts:
X_API_KEY="your_1322_ultimate_key" LANE=ultimate DURATION_SEC=300 node benchmark-x.mjs
```

**Python 3.9+:**

```bash
pip install "websockets>=13"
X_API_KEY="your_1322_x_api_key" DURATION_SEC=300 python benchmark-x.py
```

## Try it on your accounts

- Inspect sanitized event payloads across all 8 sources without a key on the 60s-delayed public sandbox: https://1322.io/sandbox
- Wire a consumer from Claude Code, Cursor, or Codex via the public MCP server (`https://1322.io/mcp`): https://1322.io/agents
- Measure live delivery on your own accounts: A one-day evaluation is available on request, reviewed by the team, no card: https://1322.io/trial

## Related

- [1322-benchmark](https://github.com/1322monitors/1322-benchmark) - vendor-neutral CLI to time a real-time feed yourself
- [1322-client](https://github.com/1322monitors/1322-client) - TypeScript/JavaScript client for the feeds
- [1322-python](https://github.com/1322monitors/1322-python) - async Python client for the feeds
- [1322monitors](https://github.com/1322monitors) - all 1322 example repos

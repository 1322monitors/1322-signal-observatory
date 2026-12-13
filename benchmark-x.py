#!/usr/bin/env python3
"""
1322 Signal Observatory — Reproducible Client-Side X Latency Verifier (Python 3.9+)

Measures end-to-end delivery latency from X's millisecond Snowflake publication
timestamp to first receipt on YOUR machine over your 1322 X WebSocket.

Install: pip install "websockets>=13"
Usage:
    X_API_KEY="your-key" python benchmark-x.py
    X_API_KEY="your-key" LANE=ultimate DURATION_SEC=600 python benchmark-x.py
"""

import asyncio
import json
import math
import os
import sys
import time
from datetime import datetime, timezone
from websockets.asyncio.client import connect

TWITTER_EPOCH_MS = 1288834974657


def snowflake_to_ms(tweet_id: str):
    if not tweet_id or not tweet_id.isdigit() or not (15 <= len(tweet_id) <= 22):
        return None
    return (int(tweet_id) >> 22) + TWITTER_EPOCH_MS


def percentile(sorted_vals, pct):
    if not sorted_vals:
        return None
    idx = max(0, min(len(sorted_vals) - 1, math.ceil((pct / 100.0) * len(sorted_vals)) - 1))
    return sorted_vals[idx]


async def main():
    api_key = os.environ.get("X_API_KEY", "").strip()
    if not api_key:
        print("Set X_API_KEY in your environment before running this benchmark.", file=sys.stderr)
        sys.exit(1)

    lane = "ultimate" if os.environ.get("LANE", "normal").lower() == "ultimate" else "normal"
    duration_sec = max(30, int(os.environ.get("DURATION_SEC", "300")))
    url = (
        "wss://ws.ultimate.1322.io/ws/ultimate"
        if lane == "ultimate"
        else "wss://ws.normal.1322.io/ws/normal"
    )

    seen = set()
    samples = []
    started = time.time()
    deadline = started + duration_sec

    print(f"[1322-bench] lane={lane} duration={duration_sec}s url={url}")
    print("[1322-bench] boundary: X Snowflake publish ms -> first receipt on this host")

    headers = {"X-API-Key": api_key}
    async with connect(url, additional_headers=headers) as ws:
        print("[1322-bench] connected; waiting for new posts on your tracked list...")
        while time.time() < deadline:
            remaining = max(0.5, deadline - time.time())
            try:
                raw = await asyncio.wait_for(ws.recv(), timeout=remaining)
            except asyncio.TimeoutError:
                break
            recv_ms = int(time.time() * 1000)
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            ev_type = str(msg.get("type") or "")
            if not ev_type.startswith("tweet.") or ev_type == "tweet.deleted":
                continue
            tweet = msg.get("tweet") or {}
            tid = str(tweet.get("id") or "")
            if not tid or tid in seen:
                continue
            pub_ms = snowflake_to_ms(tid)
            if pub_ms is None:
                continue
            lat = recv_ms - pub_ms
            if lat < -5000 or lat > 60000:
                continue
            seen.add(tid)
            handle = str((tweet.get("author") or {}).get("handle") or "unknown")
            samples.append({"tweetId": tid, "handle": handle, "eventType": ev_type, "latencyMs": lat})
            print(f"[sample #{len(samples)}] @{handle} id={tid} type={ev_type} latency={lat}ms")

    vals = sorted(s["latencyMs"] for s in samples)
    report = {
        "tool": "1322-signal-observatory-client-benchmark",
        "lane": lane,
        "boundary": "x_snowflake_publish_ms_to_client_first_receipt_ms",
        "startedAtIso": datetime.fromtimestamp(started, tz=timezone.utc).isoformat(),
        "finishedAtIso": datetime.now(tz=timezone.utc).isoformat(),
        "sampleCount": len(vals),
        "minMs": vals[0] if vals else None,
        "p25Ms": percentile(vals, 25),
        "p50Ms": percentile(vals, 50),
        "p75Ms": percentile(vals, 75),
        "p95Ms": percentile(vals, 95),
        "p99Ms": percentile(vals, 99),
        "maxMs": vals[-1] if vals else None,
    }
    print("\n=== SUMMARY ===")
    print(json.dumps(report, null, 2))


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass

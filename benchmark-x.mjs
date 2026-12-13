#!/usr/bin/env node
/**
 * 1322 Signal Observatory — Reproducible Client-Side X Latency Verifier (Node.js 22+)
 *
 * Connects to your own 1322 X WebSocket (normal or ultimate lane) and measures
 * end-to-end delivery latency from X's millisecond Snowflake publication time
 * to first receipt on YOUR machine.
 *
 * Zero dependencies (uses Node 22 built-in global WebSocket).
 *
 * Usage:
 *   X_API_KEY="your-key" node benchmark-x.mjs
 *   X_API_KEY="your-key" LANE=ultimate DURATION_SEC=600 OUT_JSON=results.json node benchmark-x.mjs
 */

import fs from "node:fs"

const TWITTER_EPOCH_MS = 1288834974657n
const API_KEY = process.env.X_API_KEY?.trim()
const LANE = (process.env.LANE || "normal").toLowerCase() === "ultimate" ? "ultimate" : "normal"
const DURATION_SEC = Math.max(30, Number(process.env.DURATION_SEC || "300") || 300)
const OUT_JSON = process.env.OUT_JSON?.trim() || ""
const OUT_CSV = process.env.OUT_CSV?.trim() || ""

if (!API_KEY) {
  console.error("Set X_API_KEY in your environment before running this benchmark.")
  process.exit(1)
}

const WS_URL =
  LANE === "ultimate"
    ? "wss://ws.ultimate.1322.io/ws/ultimate"
    : "wss://ws.normal.1322.io/ws/normal"

function snowflakeToMs(idStr) {
  if (typeof idStr !== "string" || !/^\d{15,22}$/.test(idStr)) return null
  try {
    return Number((BigInt(idStr) >> 22n) + TWITTER_EPOCH_MS)
  } catch {
    return null
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return null
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[idx]
}

const seen = new Set()
const samples = []
const startedAt = Date.now()
const stopAt = startedAt + DURATION_SEC * 1000

console.log(`[1322-bench] lane=${LANE} duration=${DURATION_SEC}s url=${WS_URL}`)
console.log("[1322-bench] clock boundary: X Snowflake publish ms -> first receipt on this host")

// Per 1322 X WebSocket docs: auth via X-API-Key header or ?token=<key> query param.
const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(API_KEY)}`)

ws.addEventListener("open", () => {
  console.log("[1322-bench] connected; waiting for first new tweets on your tracked list...")
})

ws.addEventListener("message", (ev) => {
  const recvMs = Date.now()
  let msg
  try {
    msg = JSON.parse(String(ev.data))
  } catch {
    return
  }
  const type = String(msg?.type || "")
  if (!type.startsWith("tweet.") || type === "tweet.deleted") return
  const tweetId = String(msg?.tweet?.id || "")
  if (!tweetId || seen.has(tweetId)) return
  const pubMs = snowflakeToMs(tweetId)
  if (pubMs === null) return

  const latencyMs = recvMs - pubMs
  // Discard clear local-clock-skew outliers (>60s or <-5s)
  if (latencyMs < -5000 || latencyMs > 60000) return

  seen.add(tweetId)
  const handle = String(msg?.tweet?.author?.handle || "unknown")
  samples.push({ tweetId, handle, eventType: type, publishedMs: pubMs, receivedMs: recvMs, latencyMs })
  console.log(
    `[sample #${samples.length}] @${handle} id=${tweetId} type=${type} latency=${latencyMs}ms`,
  )
})

ws.addEventListener("error", (err) => {
  console.error("[1322-bench] socket error:", err?.message || err)
})

function summarizeAndExit() {
  try {
    ws.close()
  } catch {
    /* ignore */
  }
  const vals = samples.map((s) => s.latencyMs).sort((a, b) => a - b)
  const report = {
    tool: "1322-signal-observatory-client-benchmark",
    lane: LANE,
    boundary: "x_snowflake_publish_ms_to_client_first_receipt_ms",
    startedAtIso: new Date(startedAt).toISOString(),
    finishedAtIso: new Date().toISOString(),
    sampleCount: vals.length,
    minMs: vals[0] ?? null,
    p25Ms: percentile(vals, 25),
    p50Ms: percentile(vals, 50),
    p75Ms: percentile(vals, 75),
    p95Ms: percentile(vals, 95),
    p99Ms: percentile(vals, 99),
    maxMs: vals[vals.length - 1] ?? null,
  }
  console.log("\n=== SUMMARY ===")
  console.log(JSON.stringify(report, null, 2))
  if (OUT_JSON) {
    fs.writeFileSync(OUT_JSON, JSON.stringify({ summary: report, samples }, null, 2))
    console.log(`[1322-bench] wrote JSON to ${OUT_JSON}`)
  }
  if (OUT_CSV) {
    const header = "tweet_id,handle,event_type,published_ms,received_ms,latency_ms\n"
    const body = samples
      .map((s) => `${s.tweetId},${s.handle},${s.eventType},${s.publishedMs},${s.receivedMs},${s.latencyMs}`)
      .join("\n")
    fs.writeFileSync(OUT_CSV, header + body + "\n")
    console.log(`[1322-bench] wrote CSV to ${OUT_CSV}`)
  }
  process.exit(0)
}

const timer = setInterval(() => {
  if (Date.now() >= stopAt) {
    clearInterval(timer)
    summarizeAndExit()
  }
}, 1000)

process.on("SIGINT", () => {
  clearInterval(timer)
  summarizeAndExit()
})

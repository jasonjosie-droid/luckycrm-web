# P7 Crawler Suite — Handoff Docs

**Ship date**: 2026-08-01 · **Effort**: ~27 dev-day compressed to 1 session
**Ported from**: LuckyAds v0.32.50 + cybercoms-crawler v2.1.0

## Architecture map

```
┌────────────────────────────────────────────────────────────────┐
│  Cron / Manual Trigger                                          │
│  ├─ /api/cron/discovery      (5min, Bearer CRON_TOKEN)          │
│  ├─ /api/cron/orphan-cleanup (weekly, Bearer CRON_TOKEN)        │
│  └─ /api/cron/heartbeat      (any, Bearer CRON_TOKEN)           │
└─────────────────┬──────────────────────────────────────────────┘
                  ▼
┌────────────────────────────────────────────────────────────────┐
│  Crawlers (SSE stream)                                          │
│  ├─ /api/crawl/rewardful?limit=N                                │
│  ├─ /api/crawl/goaffpro?limit=N                                 │
│  ├─ /api/crawl/uppromote?limit=N                                │
│  └─ /api/spy/scan?value=X&type=domain|advertiser_id             │
│      (Ads Transparency — proxy pool + owner detect)             │
└─────────────────┬──────────────────────────────────────────────┘
                  ▼
┌────────────────────────────────────────────────────────────────┐
│  Parsers + Detectors                                            │
│  ├─ affiliate-network.ts   (29+ signature dict, host>url>...)   │
│  ├─ affiliate-policy.ts    (regex battery + LLM fallback)       │
│  ├─ domain-matcher.ts      (Levenshtein + Bigram Jaccard)       │
│  └─ owner.ts               (6-signal weighted, threshold 70)    │
└─────────────────┬──────────────────────────────────────────────┘
                  ▼
┌────────────────────────────────────────────────────────────────┐
│  Persist                                                        │
│  ├─ AffiliateProgram   (upsert (platform,externalId))           │
│  ├─ CrawlSnapshot      (diff new/updated/dead)                  │
│  ├─ AdCreative         (retention 90d)                          │
│  ├─ CrawlJob           (lifecycle audit)                        │
│  └─ TrafficSnapshot    (SimilarWeb cache 24h)                   │
└─────────────────┬──────────────────────────────────────────────┘
                  ▼
┌────────────────────────────────────────────────────────────────┐
│  Consumers                                                      │
│  ├─ /affiliate       (existing dashboard, get data từ AffiliateProgram)
│  ├─ /spy             (new — Ads Transparency creative viewer)   │
│  ├─ /campaigns/bulk-generator (Bulk Campaign xlsx generator)    │
│  ├─ /settings/discovery-schedule (cadence config)               │
│  ├─ /settings/crawler-tokens     (UpPromote token)              │
│  └─ Alerts qua event-bus (notify MASTERMIND+OWNER trên biến động)
└────────────────────────────────────────────────────────────────┘
```

## Role gate

| Action | Roles |
|---|---|
| View crawl results | Bất kỳ session |
| Trigger crawl / spy scan / bulk campaign gen | MASTERMIND + OWNER + ADMIN + MANAGER |
| Edit Discovery Schedule | MASTERMIND + OWNER |
| Manage Proxy Pool | MASTERMIND + OWNER |
| Add Crawler Token (UpPromote) | MASTERMIND + OWNER |
| Storage stats | MASTERMIND + OWNER |
| Orphan cleanup (cron) | Bearer CRON_TOKEN |

## Env variables cần set trên droplet

```bash
CRON_TOKEN=<random-64char>              # shared secret cho /api/cron/*
GEMINI_API_KEY=<your-gemini-key>        # bulk campaign generator + policy LLM fallback
OPENAI_API_KEY=<your-openai-key>        # tuỳ chọn (OpenAI models)
# Existing env vẫn giữ: DATABASE_URL, JWT_SECRET, AI_KEY_ENCRYPTION_KEY,...
```

## Deploy checklist (P12)

```bash
ssh droplet
cd /path/to/lucky-crm
git pull origin main                                # sync 10 commit P0-P10

# 2 migration mới:
#   20260801160000_p7_crawler_foundation   (9 model)
#   20260801170000_p10_crawler_tokens      (1 model)
npx prisma migrate deploy

# 2 dep mới: undici (types), xlsx-js-style, jszip
npm ci

pm2 restart lucky-crm       # hoặc systemd reload

# Verify smoke:
curl -H "Authorization: Bearer $CRON_TOKEN" https://aff.luckycrm.net/api/cron/heartbeat
# → {ok:true, ts, uptimeSec}

# Setup crontab -e (5min discovery + weekly cleanup):
*/5  * * * * curl -sf -H "Authorization: Bearer $CRON_TOKEN" https://aff.luckycrm.net/api/cron/discovery
0    3 * * 0 curl -sf -H "Authorization: Bearer $CRON_TOKEN" https://aff.luckycrm.net/api/cron/orphan-cleanup
```

## Smoke test workflow

1. **Login MASTERMIND** → `/settings/discovery-schedule` → set rewardful=daily (hour 8 UTC).
2. `/settings/crawler-tokens` → add UpPromote Bearer token (từ F12 marketplace.uppromote.com).
3. Manual trigger từ Discovery Schedule → mở dev tools Network xem SSE stream.
4. Hoặc: `curl -N -b "lucky_session=YOUR_COOKIE" "https://aff.luckycrm.net/api/crawl/goaffpro?limit=20"` — 20 store trong ~30s.
5. Verify: `SELECT platform, COUNT(*) FROM "AffiliateProgram" GROUP BY platform;` — thấy row goaffpro/rewardful/uppromote.
6. `/campaigns/bulk-generator` → paste 2 domain (`everbee.com`, `heygen.com`) → Generate → download zip 2 xlsx.
7. `/spy` (khi UI wire xong — hiện chỉ có API `/api/spy/scan`) hoặc dùng `curl -N .../api/spy/scan?value=everbee.com&type=domain`.

## Known gaps (defer follow-up)

| Item | Status |
|---|---|
| `/spy` UI page | API xong, UI để session sau (dùng pattern BulkGenerator.tsx) |
| Fixture test 20 real HTML policy pages | Cần Jason dump — sẽ add tests khi có |
| Claude Fable/Opus pricing chính xác | Placeholder trong `pricing.ts` — Jason confirm |
| xlsx render vs template CURRENCY WON gốc | Cần Jason mở file so + tune colors nếu miss |
| `/campaigns/bulk-generator` batch mode UI toggle | Batch API endpoint sẵn, UI chỉ có sync — session sau add radio |
| CrawlerToken cho platform khác ngoài UpPromote | Extend `PLATFORMS` in TokensForm.tsx |
| Better UI cho `/settings/discovery-schedule` trigger — modal SSE progress | Skeleton chỉ alert — dùng pattern BulkGenerator SSE reader |

## Commit history (Phase → SHA)

```
P0 Foundation                          0f76f24
P1 Crawlers (Rewardful+GoAffPro+UpPromote)  e39fd5e
P2 Ads Transparency Spy + Proxy Pool   e6c0233
P3 Parsers (network+policy+matcher+site) 9249b3e
P4 LLM Core+Schemas+Pricing+Batch      f0cacdb
P5 Snapshot+Diff+Alert wiring          fde4eec
P6 Auto-enrich (SimilarWeb+trend)      f0589c2
P7 Bulk Campaign Generator (7 layer)   a86aa61
P8 Cadence UI+Trigger+Schedule API     cfc9298
P9 Utility (Wise+DUNS+Storage+cleanup) c4a1b7d
P10 Crawler Tokens (UpPromote)         e13db48
```

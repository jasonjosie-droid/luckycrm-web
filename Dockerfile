# Multi-stage Next.js 15 production build cho Lucky CRM

# 1. Deps
FROM node:20-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json* ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# 2. Builder
FROM node:20-alpine AS builder
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Session E strict TS check phase needs more heap (default ~2-4GB OOMs on
# 155+ route type-check). GH Actions runner has 7.7GB — cap at 6144MB to leave
# headroom for buildx daemon.
ENV NODE_OPTIONS=--max-old-space-size=6144
RUN npx prisma generate
RUN npm run build

# 3. Runner
FROM node:20-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl libc6-compat curl tini postgresql-client gzip
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
# HF-SNAPSHOT-DEDUPE-FIX-1 (18/08 · L86 · luật 11) — script bảo trì
# (dedupe, backfill, import) import helper thuần từ ../src/lib/*.mjs. `.next`
# bundle KHÔNG có nguồn `.mjs` này ⇒ script chết ở runner với ERR_MODULE_NOT_FOUND.
# Đo được 3 script cùng bệnh ⇒ đóng gói `src/lib` vào image (chỉ `lib` — CẤM
# `src/app`, `src/components`, không script nào cần). Guard
# `tests/kt-scripts-prod-imports` neo BẤT BIẾN này.
COPY --from=builder --chown=nextjs:nodejs /app/src/lib ./src/lib
COPY --from=builder --chown=nextjs:nodejs /app/next.config.mjs ./next.config.mjs

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://localhost:3000/api/ping || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["npx", "next", "start"]

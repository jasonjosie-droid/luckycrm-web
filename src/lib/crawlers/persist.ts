// Persist layer cho crawler results — upsert AffiliateProgram + link CrawlSnapshot cho diff.
// Design: 1 lần commit đầy đủ 1 crawl run (không stream write để giảm DB round-trip trên batch lớn).
// Diff logic: previous snapshot cùng platform → new = current - prev, dead = prev - current, updated = intersection có change.

import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { fireCrawlDiffAlerts } from '../alerts/crawl-events';
import { safeHttpUrl } from '../url-safety';
import type { PartialProgram } from './types';

export type PersistResult = {
  total: number;
  created: number;
  updated: number;
  dead: number;
  snapshotId: string;
};

// ISO week label "YYYY-Www" cho snapshot bucket.
function isoWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

// Upsert 1 program, trả `wasCreated` để đếm new vs updated.
async function upsertProgram(program: PartialProgram, crawledAt: Date): Promise<'created' | 'updated'> {
  const existing = await prisma.affiliateProgram.findUnique({
    where: { platform_externalId: { platform: program.platform, externalId: program.externalId } },
    select: { id: true },
  });
  const data = {
    platform: program.platform,
    externalId: program.externalId,
    name: program.name,
    domain: program.domain ?? null,
    // C10 defense-in-depth: chokepoint for all crawlers. Even if a specific
    // crawler forgets to sanitize (safeHttpUrl in uppromote.ts + goaffpro etc),
    // no non-http(s) URL is ever persisted to the DB and served back as href.
    signupUrl: safeHttpUrl(program.signupUrl),
    logoUrl: safeHttpUrl(program.logoUrl),
    description: program.description ?? null,
    commission: program.commission ?? null,
    commissionType: program.commissionType ?? null,
    cookieDuration: program.cookieDuration ?? null,
    commissionDur: program.commissionDur ?? null,
    currency: program.currency ?? null,
    category: program.category ?? null,
    status: program.status ?? 'active',
    autoApprove: program.autoApprove ?? null,
    extra: program.extra ? (program.extra as Prisma.InputJsonValue) : Prisma.JsonNull,
    crawledAt,
  };
  if (existing) {
    await prisma.affiliateProgram.update({ where: { id: existing.id }, data });
    return 'updated';
  }
  await prisma.affiliateProgram.create({ data });
  return 'created';
}

// Persist toàn bộ programs + tạo snapshot + diff.
export async function persistCrawlResult(
  jobId: string,
  platform: string,
  programs: PartialProgram[],
): Promise<PersistResult> {
  const now = new Date();
  let created = 0;
  let updated = 0;

  for (const program of programs) {
    const result = await upsertProgram(program, now);
    if (result === 'created') created++;
    else updated++;
  }

  const currentIds = programs.map((p) => p.externalId);
  const prev = await prisma.crawlSnapshot.findFirst({
    where: { platform },
    orderBy: { crawledAt: 'desc' },
    select: { id: true, offerIds: true },
  });

  const prevIds: string[] = Array.isArray(prev?.offerIds) ? (prev?.offerIds as string[]) : [];
  const currentSet = new Set(currentIds);
  const deadIds = prevIds.filter((id) => !currentSet.has(id));

  // Mark dead offer status='inactive' (không xoá, giữ history).
  if (deadIds.length) {
    await prisma.affiliateProgram.updateMany({
      where: { platform, externalId: { in: deadIds } },
      data: { status: 'inactive' },
    });
  }

  const snapshot = await prisma.crawlSnapshot.create({
    data: {
      platform,
      jobId,
      offerIds: currentIds,
      week: isoWeek(now),
      crawledAt: now,
      prevId: prev?.id ?? null,
    },
    select: { id: true },
  });

  // Fire alerts (best-effort, không block main flow).
  fireCrawlDiffAlerts({ platform, jobId, created, dead: deadIds.length, total: programs.length })
    .catch(() => { /* silent — alert failure không được cản ship result */ });

  return {
    total: programs.length,
    created,
    updated,
    dead: deadIds.length,
    snapshotId: snapshot.id,
  };
}

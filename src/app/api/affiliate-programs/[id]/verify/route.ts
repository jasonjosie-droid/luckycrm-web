// POST /api/affiliate-programs/[id]/verify — server-side Rewardful verification.
// Nt-3 P2.2 · Port from luckyads-extension/background.js:1603 (verifyRewardfulCandidate)
// and lib/rewardful.js:207 (rewardfulVerificationFromPage). Server-side substitute for
// chrome.tabs.create() + chrome.scripting.executeScript() — regex-based DOM signal
// extraction (no cheerio dep) + Google DNS API for CNAME check.
//
// Body: { candidateIds?: string[] } — batch verify (max 50/request). Empty = single
// verify by [id] path param.
// Response: { ok, verified: [{ id, verificationStatus, confidence, ... }] }.
//
// Verify outcomes (mirror luckyads-ext):
//   - confirmed:  Rewardful signals detected (script/api/data-attr/CNAME)
//   - challenged: Cloudflare/human check hit (Just a moment | cf-chl-…)
//   - unverified: 2xx page fetched but no signals; safe to retry later
// Failure (network/timeout) leaves status='unknown' with `extra.verification.error`.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const MAX_BATCH = 50;
const FETCH_TIMEOUT_MS = 15_000;

// ── Regex-based extraction mirroring luckyads-extension/background.js:1559
//    extractRewardfulPage(). We deliberately avoid cheerio/jsdom to keep the
//    deploy surface small — Rewardful signals are all regex-friendly.
type ExtractedSignals = {
  challenge: boolean;
  rewardfulKey: string;
  hasRewardfulScript: boolean;
  hasRewardfulApi: boolean;
  name: string;
  description: string;
  commission: string;
  commissionType: '' | 'recurring' | 'one-time';
  cookieDuration: string;
  portalUrls: string[];
};

function stripTags(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSignals(html: string): ExtractedSignals {
  const bodyText = stripTags(html.match(/<body[\s\S]*?<\/body>/i)?.[0] || html);
  const challenge = /Just a moment|challenge-platform|cf-chl-/i.test(html);
  const rewardfulKey = html.match(/<script[^>]*data-rewardful=["']([^"']+)["']/i)?.[1] || '';
  const hasRewardfulScript = /<script[^>]*src=["'][^"']*(?:r\.wdfl\.co|cdn\.getrewardful\.com|rewardful)/i.test(html);
  const hasRewardfulApi = /api\.getrewardful\.com/i.test(html);
  const commission = bodyText.match(/\d+(?:\.\d+)?\s*%\s*(?:commission|recurring|one[- ]time)/i)?.[0]
    || bodyText.match(/\$\d+(?:\.\d+)?\s*(?:commission|per sale|per referral)/i)?.[0] || '';
  const cookie = bodyText.match(/(\d+)\s*days?\s*cookie/i)?.[1] || '';
  const commissionType: ExtractedSignals['commissionType'] = /recurring|lifetime|every payment|all payments/i.test(bodyText) ? 'recurring'
    : /one[- ]?time|per sale|per referral/i.test(bodyText) ? 'one-time'
    : '';
  const name = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, '').trim()
    || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.split('|')[0]?.trim()
    || '';
  const description = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1] || '';
  const portalUrls = [...html.matchAll(/<a[^>]*href=["']([^"']+)["']/gi)]
    .map((m) => m[1])
    .filter((u) => /getrewardful|affiliate|partner/i.test(u))
    .slice(0, 30);
  return { challenge, rewardfulKey, hasRewardfulScript, hasRewardfulApi, name, description, commission, commissionType, cookieDuration: cookie ? `${cookie}d` : '', portalUrls };
}

// Google Public DNS resolver — mirrors luckyads-ext/background.js:1551. Returns
// true when the hostname CNAMEs to domains.rewardful.com (definitive signal).
async function checkRewardfulCname(hostname: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=CNAME`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json() as { Answer?: Array<{ data?: string }> };
    return (data.Answer || []).some((it) => String(it.data || '').replace(/\.$/, '').toLowerCase() === 'domains.rewardful.com');
  } catch { return false; }
}

async function fetchHtml(url: string): Promise<{ html: string; ok: boolean; status: number } | { error: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; LKCRM-AffiliateVerify/1.0; +https://lkcrm.internal)',
        'Accept': 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);
    const html = await res.text();
    return { html, ok: res.ok, status: res.status };
  } catch (err) {
    return { error: (err as Error).message || 'fetch failed' };
  }
}

type VerifyOutcome = {
  id: string;
  verificationStatus: 'confirmed' | 'challenged' | 'unverified' | 'unknown';
  confidence: number;
  status: string;
  challengeReason?: string;
  extractedName?: string;
  commission?: string;
  commissionType?: string;
  cookieDuration?: string;
  error?: string;
};

async function verifyOne(program: { id: string; domain: string | null; signupUrl: string | null; name: string }): Promise<VerifyOutcome> {
  const url = program.signupUrl || (program.domain ? `https://${program.domain}/` : '');
  if (!url) {
    return { id: program.id, verificationStatus: 'unknown', confidence: 0, status: 'unknown', error: 'no-url' };
  }
  const hostname = program.domain || (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  const [pageResult, cnameMatch] = await Promise.all([
    fetchHtml(url),
    hostname ? checkRewardfulCname(hostname) : Promise.resolve(false),
  ]);
  if ('error' in pageResult) {
    return { id: program.id, verificationStatus: 'unknown', confidence: 0, status: 'unknown', error: pageResult.error };
  }
  const signals = extractSignals(pageResult.html);
  const confirmed = Boolean(signals.rewardfulKey || signals.hasRewardfulScript || signals.hasRewardfulApi || cnameMatch);
  const verificationStatus: VerifyOutcome['verificationStatus'] = signals.challenge ? 'challenged' : confirmed ? 'confirmed' : 'unverified';
  const status = signals.challenge ? 'challenged' : confirmed ? 'active' : 'unknown';
  return {
    id: program.id,
    verificationStatus,
    status,
    confidence: confirmed ? 100 : signals.challenge ? 60 : 40,
    challengeReason: signals.challenge ? 'Cloudflare challenge requires manual verification.' : undefined,
    extractedName: signals.name || undefined,
    commission: signals.commission || undefined,
    commissionType: signals.commissionType || undefined,
    cookieDuration: signals.cookieDuration || undefined,
  };
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const _gate = await checkFeatureApi('metaspy.affiliate-programs');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const authResult = await checkCrawlApiRole('trigger', session);
  if (authResult instanceof Response) return authResult;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({})) as { candidateIds?: string[] };
  const ids = Array.isArray(body.candidateIds) && body.candidateIds.length
    ? body.candidateIds.slice(0, MAX_BATCH)
    : [id];

  const programs = await prisma.affiliateProgram.findMany({
    where: { id: { in: ids }, platform: 'rewardful' },
    select: { id: true, domain: true, signupUrl: true, name: true, extra: true },
  });
  if (!programs.length) {
    return NextResponse.json({ ok: false, error: 'no programs found for verify' }, { status: 404 });
  }

  const outcomes: VerifyOutcome[] = [];
  for (const p of programs) {
    const outcome = await verifyOne(p);
    outcomes.push(outcome);
    const priorExtra = (p.extra as Record<string, unknown> | null) || {};
    await prisma.affiliateProgram.update({
      where: { id: p.id },
      data: {
        status: outcome.status,
        commission: outcome.commission || undefined,
        commissionType: outcome.commissionType || undefined,
        cookieDuration: outcome.cookieDuration || undefined,
        extra: {
          ...priorExtra,
          verification: {
            status: outcome.verificationStatus,
            confidence: outcome.confidence,
            challengeReason: outcome.challengeReason || null,
            extractedName: outcome.extractedName || null,
            error: outcome.error || null,
            lastVerifiedAt: new Date().toISOString(),
          },
        },
      },
    });
  }

  return NextResponse.json({ ok: true, verified: outcomes, count: outcomes.length });
}

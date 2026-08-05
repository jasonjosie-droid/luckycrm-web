// PANDORA · draft DB access + drift computation.
// Draft body lives in DB (PandoraDraft). Git is source of truth (card .md files).
// A draft is "committed" when the card body hash on disk matches the draft body.

import { createHash } from 'node:crypto';
import { prisma } from '@/lib/db';
import type { PandoraDrift, PandoraCard } from './types';

// Match scripts/pandora-atlas.mjs `sha8` (sha256 first 8 hex chars) so a draft
// whose body hash equals a card's `bodyHash` is unambiguously "committed".
export function sha8(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 8);
}

export type DraftRow = {
  id: number;
  nodeId: string;
  body: string;
  baseHash: string | null;
  editedBy: number;
  editedAt: Date;
  createdAt: Date;
};

export async function listAllDrafts(): Promise<DraftRow[]> {
  return prisma.pandoraDraft.findMany({ orderBy: [{ editedAt: 'desc' }] });
}

export async function getDraft(nodeId: string): Promise<DraftRow | null> {
  return prisma.pandoraDraft.findUnique({ where: { nodeId } });
}

export async function upsertDraft(
  nodeId: string,
  body: string,
  baseHash: string | null,
  editedBy: number,
): Promise<DraftRow> {
  return prisma.pandoraDraft.upsert({
    where: { nodeId },
    create: { nodeId, body, baseHash, editedBy },
    update: { body, baseHash, editedBy },
  });
}

export async function deleteDraft(nodeId: string): Promise<{ deleted: boolean }> {
  const r = await prisma.pandoraDraft.deleteMany({ where: { nodeId } });
  return { deleted: r.count > 0 };
}

// Cutoff: nháp > 7 ngày chưa commit → STALE_DRAFT (Jason chốt O1).
export const STALE_DRAFT_DAYS = 7;
export const STALE_DRAFT_MS = STALE_DRAFT_DAYS * 24 * 60 * 60 * 1000;

// Compute PENDING_DRAFT (≤7d, yellow) / STALE_DRAFT (>7d, red).
// A draft is "committed" when the current card body hash on disk == sha8(draft.body).
// Uncommitted or missing-card drafts are always PENDING/STALE.
export function computeDraftDrift(
  drafts: DraftRow[],
  cards: PandoraCard[],
  now: Date = new Date(),
): PandoraDrift[] {
  const cardByNodeId = new Map<string, PandoraCard>();
  for (const c of cards) cardByNodeId.set(c.id, c);

  const out: PandoraDrift[] = [];
  for (const d of drafts) {
    const card = cardByNodeId.get(d.nodeId);
    if (card && card.bodyHash && card.bodyHash === sha8(d.body)) {
      // Draft body is byte-identical to the committed card → treat as committed;
      // the row is stale metadata (cleanup should follow on the next commit run).
      continue;
    }
    const ageMs = now.getTime() - d.editedAt.getTime();
    const hh = String(d.editedAt.getHours()).padStart(2, '0');
    const mm = String(d.editedAt.getMinutes()).padStart(2, '0');
    const detail = card
      ? `BẢN NHÁP · sửa ${hh}:${mm} · chưa commit`
      : `BẢN NHÁP mới cho nodeId "${d.nodeId}" · chưa có card ở docs/pandora/ · chưa commit`;
    if (ageMs > STALE_DRAFT_MS) {
      out.push({
        type: 'STALE_DRAFT',
        severity: 'red',
        subject: d.nodeId,
        detail: `${detail} · quá ${STALE_DRAFT_DAYS} ngày`,
      });
    } else {
      out.push({
        type: 'PENDING_DRAFT',
        severity: 'yellow',
        subject: d.nodeId,
        detail,
      });
    }
  }
  return out;
}

// Public shape returned to the client tab. Merges draft body over card body so
// the UI can render "live" preview immediately after Save, without a deploy.
export type DraftPreview = {
  nodeId: string;
  body: string;
  baseHash: string | null;
  editedAt: string; // ISO
  ageMs: number;
  stale: boolean;
  hasCard: boolean;
};

export function draftsToPreview(
  drafts: DraftRow[],
  cards: PandoraCard[],
  now: Date = new Date(),
): DraftPreview[] {
  const cardByNodeId = new Set(cards.map((c) => c.id));
  return drafts.map((d) => {
    const ageMs = now.getTime() - d.editedAt.getTime();
    return {
      nodeId: d.nodeId,
      body: d.body,
      baseHash: d.baseHash,
      editedAt: d.editedAt.toISOString(),
      ageMs,
      stale: ageMs > STALE_DRAFT_MS,
      hasCard: cardByNodeId.has(d.nodeId),
    };
  });
}

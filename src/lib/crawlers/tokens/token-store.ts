// CrawlerToken store — encrypted store for platform auth tokens (UpPromote, ...).
// Reuse Context Library Encryptor.

import { prisma } from '../../db';
import { Encryptor } from '../../context-library/encryptor';

const TAG = 'aes-256-gcm';

export type TokenSummary = {
  id: string;
  platform: string;
  label: string | null;
  active: boolean;
  preview: string;
  createdAt: Date;
  updatedAt: Date;
};

function maskToken(t: string): string {
  if (!t || t.length <= 8) return '••••';
  return `${t.slice(0, 4)}••••${t.slice(-4)}`;
}

export async function addToken(platform: string, token: string, label: string | null, addedBy: number): Promise<{ id: string }> {
  const clean = token.trim().replace(/^Bearer\s+/i, '');
  const tokenEnc = Encryptor.encrypt(TAG, clean);
  const row = await prisma.crawlerToken.create({
    data: { platform, label, tokenEnc, addedBy },
    select: { id: true },
  });
  return row;
}

export async function listTokens(platform?: string): Promise<TokenSummary[]> {
  const rows = await prisma.crawlerToken.findMany({
    where: platform ? { platform } : {},
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => {
    let preview = '••••';
    try { preview = maskToken(Encryptor.decrypt(TAG, r.tokenEnc)); } catch { /* skip */ }
    return {
      id: r.id, platform: r.platform, label: r.label, active: r.active, preview,
      createdAt: r.createdAt, updatedAt: r.updatedAt,
    };
  });
}

export async function getActiveToken(platform: string): Promise<string | null> {
  const row = await prisma.crawlerToken.findFirst({
    where: { platform, active: true },
    orderBy: { updatedAt: 'desc' },
  });
  if (!row) return null;
  try { return Encryptor.decrypt(TAG, row.tokenEnc); } catch { return null; }
}

export async function toggleToken(id: string, active: boolean): Promise<void> {
  await prisma.crawlerToken.update({ where: { id }, data: { active } });
}

export async function deleteToken(id: string): Promise<void> {
  await prisma.crawlerToken.delete({ where: { id } });
}

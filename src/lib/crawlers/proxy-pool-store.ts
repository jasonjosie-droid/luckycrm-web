// ProxyPool store — CRUD wrapper với encryption via Context Library Encryptor.
// Store: DB field `proxyUrlEnc` = ciphertext, decrypt on read.

import { prisma } from '../db';
import { Encryptor } from '../context-library/encryptor';

const TAG = 'aes-256-gcm';

export type ProxySummary = {
  id: string;
  label: string | null;
  active: boolean;
  failCount: number;
  lastUsedAt: Date | null;
  lastTestedAt: Date | null;
  lastTestOk: boolean | null;
  preview: string;      // masked (e.g. http://***:***@***:8080)
  createdAt: Date;
};

function maskProxyUrl(url: string): string {
  try {
    const u = new URL(url);
    const auth = u.username ? '***:***@' : '';
    return `${u.protocol}//${auth}${u.hostname}:${u.port}`;
  } catch {
    return '****';
  }
}

export async function addProxy(proxyUrl: string, label: string | null, addedBy: number): Promise<{ id: string }> {
  const encrypted = Encryptor.encrypt(TAG, proxyUrl);
  const row = await prisma.proxyPool.create({
    data: { proxyUrlEnc: encrypted, label, addedBy },
    select: { id: true },
  });
  return row;
}

export async function bulkAddProxies(lines: string[], addedBy: number): Promise<{ added: number }> {
  let added = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    try {
      await addProxy(line, null, addedBy);
      added++;
    } catch { /* skip invalid */ }
  }
  return { added };
}

export async function listProxies(includeInactive = false): Promise<ProxySummary[]> {
  const rows = await prisma.proxyPool.findMany({
    where: includeInactive ? {} : { active: true },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => {
    let preview = '****';
    try { preview = maskProxyUrl(Encryptor.decrypt(TAG, r.proxyUrlEnc)); } catch { /* decrypt fail */ }
    return {
      id: r.id,
      label: r.label,
      active: r.active,
      failCount: r.failCount,
      lastUsedAt: r.lastUsedAt,
      lastTestedAt: r.lastTestedAt,
      lastTestOk: r.lastTestOk,
      preview,
      createdAt: r.createdAt,
    };
  });
}

export async function getActiveProxyUrls(): Promise<string[]> {
  const rows = await prisma.proxyPool.findMany({
    where: { active: true },
    select: { proxyUrlEnc: true },
  });
  const out: string[] = [];
  for (const r of rows) {
    try { out.push(Encryptor.decrypt(TAG, r.proxyUrlEnc)); } catch { /* skip corrupt */ }
  }
  return out;
}

export async function toggleProxy(id: string, active: boolean): Promise<void> {
  await prisma.proxyPool.update({ where: { id }, data: { active } });
}

export async function deleteProxy(id: string): Promise<void> {
  await prisma.proxyPool.delete({ where: { id } });
}

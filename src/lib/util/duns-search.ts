// D&B UPIK search — scrape public search form (không cần API key).
// Chỉ minimal: search by company name → return top 5 candidates.
// Skeleton: cần tune HTML selector khi thấy real response.

import { prisma } from '../db';

const UPIK_SEARCH = 'https://www.upik.de/en/search_upik.cgi';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36';

export type DunsMatch = {
  dunsNumber: string;
  companyName: string;
  country: string;
  address: string;
};

export async function searchDuns(companyName: string, country?: string): Promise<DunsMatch[]> {
  const body = new URLSearchParams({
    companyname: companyName,
    country: country || '',
    action: 'search',
  }).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(UPIK_SEARCH, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
      body,
    });
    if (!res.ok) return [];
    const html = await res.text();
    // Naive regex extract — real UPIK page có bảng tbody. Refine sau khi test.
    const rows: DunsMatch[] = [];
    const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let m;
    while ((m = rowRe.exec(html)) && rows.length < 10) {
      const cells: string[] = [];
      const cellRe = /<td[^>]*>([\s\S]*?)<\/td>/gi;
      let c;
      while ((c = cellRe.exec(m[1]))) cells.push(c[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      if (cells.length >= 3 && /^\d{6,}$/.test(cells[0])) {
        rows.push({
          dunsNumber: cells[0],
          companyName: cells[1] || '',
          country: cells[2] || country || '',
          address: cells.slice(3).join(', '),
        });
      }
    }
    return rows;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// Cache into DunsRecord table (upsert theo dunsNumber).
export async function saveMatches(matches: DunsMatch[]): Promise<void> {
  for (const m of matches) {
    await prisma.dunsRecord.upsert({
      where: { dunsNumber: m.dunsNumber },
      create: {
        dunsNumber: m.dunsNumber,
        companyName: m.companyName,
        country: m.country,
        address: m.address,
        registrationStatus: null,
      },
      update: {
        companyName: m.companyName,
        country: m.country,
        address: m.address,
      },
    });
  }
}

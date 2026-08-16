// K7b · V4 · REVEAL PASSWORD (D51 · D104).
//
// POST /api/offers/:id/reveal-password → { ok: true, plain: string | null }
//
// Gác **FOUNDER+** ở SERVER (M3b): bản rõ CHỈ rời server khi vai đủ.
// Vai thấp hơn ⇒ 403 (KHÔNG trả bản mã rồi ẩn bằng CSS).
// Encryptor `aes-256-gcm` (context-library/encryptor.ts) — thiếu env
// LP_AI_KEY_ENC_SECRET tự throw (bài học L21 · seed weak-default · D104).
//
// KHÔNG audit từng lần xem (D104: "không nhật ký bắt buộc mỗi lần xem").
// Nếu tương lai cần audit, thêm audit() với action='OFFER.REVEAL_PASSWORD'.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { Encryptor } from '@/lib/context-library/encryptor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  // 🟥 D51: xem bản rõ CHỈ từ FOUNDER trở lên (không phải LEADER)
  if (!await hasWsRole(session, 'FOUNDER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined ? {} : { workspaceId: ws === -1 ? -1 : ws };

  const offer = await prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: { regPasswordEnc: true },
  });
  if (!offer) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (!offer.regPasswordEnc) return NextResponse.json({ ok: true, plain: null });

  try {
    const plain = Encryptor.decrypt('aes-256-gcm', offer.regPasswordEnc);
    return NextResponse.json({ ok: true, plain });
  } catch (err) {
    // Thiếu env / khoá sai / bản mã hỏng — trả 500 với message rõ để Jason chẩn đoán.
    return NextResponse.json(
      { ok: false, error: 'decrypt-failed', message: String((err as Error).message) },
      { status: 500 },
    );
  }
}

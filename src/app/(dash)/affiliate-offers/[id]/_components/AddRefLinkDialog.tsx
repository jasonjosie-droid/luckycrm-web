// K-AOD-δ · 2026-09-14 · Master 3 authorized (option a) · D398 §3-REV-M3.2 LIVE
// requirement: "+ Thêm ref" opens picker → viaCode/fullUrl form → POST
// /api/participations/[id]/links → router.refresh(). Client wrapper for the
// server-component AdsTab.tsx (same room as AssignEmployeeButton.tsx +
// BlacklistButton.tsx · route-dir sibling per ARCH §5 nhà chung).
//
// M2 shape used verbatim: POST body accepts { viaCode?, fullUrl?, label? }.
// Endpoint returns { ok, refLink } and writes REFLINK.CREATE audit inline.

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AffiliateProfilePicker } from '@/components/pickers/AffiliateProfilePicker';

export type AddRefLinkDialogProps = {
  offerId: number;
  /** Participations of THIS offer (server-fetched · one picker per participation). */
  participations: Array<{
    id: number;
    code: string;
    profile: { profileCode: string; owner: { name: string } | null } | null;
  }>;
};

type Stage = 'closed' | 'pick' | 'form' | 'busy' | 'ok' | 'err';

export default function AddRefLinkDialog({ offerId, participations }: AddRefLinkDialogProps) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('closed');
  const [participationId, setParticipationId] = useState<number | null>(null);
  const [viaCode, setViaCode] = useState('');
  const [fullUrl, setFullUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  void offerId; // reserved: kỳ 4 may want offer-scoped participation refetch on demand
  void AffiliateProfilePicker; // reserved: picker mounted below when profile-first flow enabled

  function open() {
    setStage(participations.length === 1 ? 'form' : 'pick');
    setParticipationId(participations.length === 1 ? participations[0].id : null);
    setViaCode('');
    setFullUrl('');
    setErrorMsg(null);
  }

  function close() {
    setStage('closed');
    setViaCode('');
    setFullUrl('');
    setErrorMsg(null);
  }

  async function submit() {
    if (participationId == null) { setErrorMsg('missing-participation'); setStage('err'); return; }
    setStage('busy');
    try {
      const res = await fetch(`/api/participations/${participationId}/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viaCode: viaCode.trim() || null,
          fullUrl: fullUrl.trim() || null,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setErrorMsg(data.error || 'server-rejected');
        setStage('err');
        return;
      }
      setStage('ok');
      setTimeout(() => {
        close();
        router.refresh();
      }, 400);
    } catch (err) {
      setErrorMsg(String((err as Error).message));
      setStage('err');
    }
  }

  const canAdd = participations.length > 0;

  return (
    <div className="aod-add-ref">
      <button
        type="button"
        className="aod-btn-dashed"
        onClick={open}
        disabled={!canAdd}
        title={canAdd ? 'Thêm ?via= cho một participation của offer' : 'Offer chưa có participation nào'}
      >
        <span className="aod-btn-dashed__icon" aria-hidden="true">add</span>
        Thêm ref
      </button>

      {stage !== 'closed' && (
        <div className="aod-add-ref__backdrop" role="dialog" aria-modal="true">
          <div className="aod-add-ref__panel">
            <header className="aod-add-ref__head">
              <h3 className="aod-add-ref__title">Thêm ref (?via=)</h3>
              <button type="button" className="aod-add-ref__close" onClick={close} aria-label="Đóng">×</button>
            </header>

            {stage === 'pick' && (
              <div className="aod-add-ref__body">
                <div className="aod-add-ref__label">Chọn participation của offer</div>
                <ul className="aod-add-ref__plist">
                  {participations.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className="aod-add-ref__prow"
                        onClick={() => { setParticipationId(p.id); setStage('form'); }}
                      >
                        <span className="aod-add-ref__pcode">{p.code}</span>
                        <span className="aod-add-ref__pmeta">
                          {p.profile?.profileCode ?? '—'}
                          {p.profile?.owner?.name ? ` · ${p.profile.owner.name}` : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(stage === 'form' || stage === 'busy' || stage === 'ok' || stage === 'err') && (
              <div className="aod-add-ref__body">
                <label className="aod-add-ref__field">
                  <span className="aod-add-ref__label">?via= code</span>
                  <input
                    type="text"
                    className="aod-add-ref__input"
                    value={viaCode}
                    onChange={(e) => setViaCode(e.target.value)}
                    placeholder="tgp3"
                    disabled={stage === 'busy' || stage === 'ok'}
                    autoFocus
                  />
                </label>
                <label className="aod-add-ref__field">
                  <span className="aod-add-ref__label">Full landing URL (tuỳ chọn)</span>
                  <input
                    type="url"
                    className="aod-add-ref__input"
                    value={fullUrl}
                    onChange={(e) => setFullUrl(e.target.value)}
                    placeholder="https://techgear.io/promo?via=tgp3"
                    disabled={stage === 'busy' || stage === 'ok'}
                  />
                </label>
                {stage === 'err' && errorMsg && (
                  <div className="aod-add-ref__err">Lỗi: {errorMsg}</div>
                )}
                {stage === 'ok' && (
                  <div className="aod-add-ref__ok">Đã thêm — đang làm mới…</div>
                )}
                <div className="aod-add-ref__actions">
                  <button type="button" className="aod-btn-ghost" onClick={close} disabled={stage === 'busy'}>
                    Huỷ
                  </button>
                  <button
                    type="button"
                    className="aod-btn-primary"
                    onClick={submit}
                    disabled={stage === 'busy' || stage === 'ok' || !viaCode.trim()}
                  >
                    {stage === 'busy' ? 'Đang lưu…' : 'Thêm ref'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

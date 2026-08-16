'use client';

// K7d · TẠO DỰ ÁN · form client (2026-08-17 · D112 · D99 vế 3)
//
// 3 ô: landingDomain (bắt buộc) · offerName (rỗng ⇒ = domain, khớp POST hiện tại)
// · projectCode + nút Gợi ý.
//
// CẤM `prompt()`/`confirm()` — inline error hint dưới mỗi ô (D99: UI không rườm rà,
// D92 tiền lệ cho ca nhập tiền · MASTER mở rộng ⑤a).
//
// Client kiểm để đỡ ma sát (call GET /api/offers/code-check). CỔNG THẬT là server:
// POST /api/offers validate lại (V5), trùng ⇒ 409 · lệch format ⇒ 400.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type CheckResult = {
  ok: boolean;
  codeOk: boolean | null;
  codeReason?: string;
  codeConflict?: string;
  domainOk: boolean | null;
  domainConflict?: { id: number; offerName: string } | null;
  suggestion: string | null;
};

type CreateResult = {
  ok: boolean;
  offer?: { id: number };
  error?: string;
  reason?: string;
  message?: string;
  conflict?: string;
  conflictName?: string;
  existingId?: number | null;
};

export function NewOfferForm({ initialDomain }: { initialDomain: string }) {
  const router = useRouter();
  const [domain, setDomain] = useState(initialDomain);
  const [offerName, setOfferName] = useState('');
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runCheck = useCallback(async (d: string, c: string) => {
    const params = new URLSearchParams();
    if (d) params.set('domain', d);
    if (c) params.set('code', c);
    if (!params.toString()) {
      setCheck(null);
      setChecking(false);
      return;
    }
    setChecking(true);
    try {
      const res = await fetch(`/api/offers/code-check?${params.toString()}`, {
        method: 'GET',
        credentials: 'same-origin',
      });
      const data = (await res.json()) as CheckResult;
      setCheck(data);
    } catch {
      setCheck(null);
    } finally {
      setChecking(false);
    }
  }, []);

  // Debounce check on domain/code change
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runCheck(domain, code.trim().toUpperCase()), 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [domain, code, runCheck]);

  const codeUpper = code.trim().toUpperCase();

  // Điều kiện cho phép bấm Tạo:
  // - domain có nội dung (server sẽ normalize + reject nếu rỗng-sau-normalize)
  // - nếu có nhập code: codeOk phải true (đã check xong)
  // - domainOk phải true (nếu đang có check)
  const codeValid = codeUpper === '' || check?.codeOk === true;
  const domainValid = domain.trim() !== '' && (check?.domainOk === true || check?.domainOk === null);
  const canSubmit = !submitting && !checking && domainValid && codeValid;

  const suggestion = check?.suggestion || null;

  const handleSuggest = () => {
    if (suggestion) setCode(suggestion);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitErr(null);
    try {
      const res = await fetch('/api/offers', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          landingDomain: domain.trim(),
          offerName: offerName.trim(),
          projectCode: codeUpper || undefined,
        }),
      });
      const data = (await res.json()) as CreateResult;
      if (!res.ok || !data.ok || !data.offer?.id) {
        // Diễn dịch lỗi từ server (V5 · duplicate-domain · invalid/duplicate-projectCode)
        let msg = data.message || data.error || 'Không tạo được dự án.';
        if (data.error === 'duplicate-projectCode' && data.conflict) {
          msg = `Mã "${data.conflict}" đã trùng${data.conflictName ? ` với dự án "${data.conflictName}"` : ''} (${data.reason === 'family_hijack' ? 'cướp gốc mã họ' : 'trùng y hệt'}).`;
        } else if (data.error === 'invalid-projectCode') {
          msg = 'Mã dự án phải đúng 3 chữ in hoa (A-Z).';
        }
        setSubmitErr(msg);
        setSubmitting(false);
        return;
      }
      // Tạo xong ⇒ redirect thẳng vào tab Profile (LUẬT MẸ · một form hai lối vào)
      router.push(`/affiliate-offers/${data.offer.id}?tab=profile`);
    } catch (err) {
      setSubmitErr((err as Error).message || 'Lỗi mạng.');
      setSubmitting(false);
    }
  };

  // Text hint cho từng ô
  let codeHint: { text: string; kind: 'ok' | 'err' | 'idle' } = { text: '', kind: 'idle' };
  if (codeUpper === '') {
    codeHint = { text: '3 chữ in hoa (VD: BIN · SCI · EVR). Bấm "Gợi ý" nếu chưa nghĩ ra.', kind: 'idle' };
  } else if (check?.codeOk === true) {
    codeHint = { text: 'Mã hợp lệ.', kind: 'ok' };
  } else if (check?.codeOk === false) {
    if (check.codeReason === 'format') {
      codeHint = { text: 'Mã phải đúng 3 chữ in hoa (A-Z), không số.', kind: 'err' };
    } else if (check.codeReason === 'duplicate') {
      codeHint = { text: `Mã "${check.codeConflict}" đã trùng với dự án khác.`, kind: 'err' };
    } else if (check.codeReason === 'family_hijack') {
      codeHint = { text: `Mã "${codeUpper}" là gốc của họ "${check.codeConflict}" đã có — chọn mã khác.`, kind: 'err' };
    }
  }

  let domainHint: { text: string; kind: 'ok' | 'err' | 'idle' } = { text: '', kind: 'idle' };
  if (domain.trim() === '') {
    domainHint = { text: 'Ví dụ: scispace.com · https://everbee.io', kind: 'idle' };
  } else if (check?.domainOk === false && check.domainConflict) {
    domainHint = {
      text: `Domain đã có dự án "${check.domainConflict.offerName}" (#${check.domainConflict.id}).`,
      kind: 'err',
    };
  } else if (check?.domainOk === true) {
    domainHint = { text: 'Domain còn trống — tạo mới được.', kind: 'ok' };
  }

  return (
    <form onSubmit={handleSubmit} className="card p-5 space-y-4">
      <div>
        <label htmlFor="k7d-domain" className="block text-sm font-medium text-primary mb-1">
          Landing domain <span className="text-red-500">*</span>
        </label>
        <input
          id="k7d-domain"
          type="text"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="scispace.com"
          required
          autoFocus
          className="w-full px-3 py-2 rounded border border-input bg-surface text-primary text-sm"
        />
        <HintLine hint={domainHint} />
      </div>

      <div>
        <label htmlFor="k7d-name" className="block text-sm font-medium text-primary mb-1">
          Tên dự án <span className="text-secondary text-xs">(tuỳ chọn — bỏ trống sẽ lấy domain)</span>
        </label>
        <input
          id="k7d-name"
          type="text"
          value={offerName}
          onChange={(e) => setOfferName(e.target.value)}
          placeholder={domain || 'Tên hiển thị'}
          maxLength={255}
          className="w-full px-3 py-2 rounded border border-input bg-surface text-primary text-sm"
        />
      </div>

      <div>
        <label htmlFor="k7d-code" className="block text-sm font-medium text-primary mb-1">
          Mã dự án <span className="text-secondary text-xs">(3 chữ in hoa · tuỳ chọn)</span>
        </label>
        <div className="flex gap-2">
          <input
            id="k7d-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 3))}
            placeholder="ABC"
            maxLength={3}
            className="flex-1 px-3 py-2 rounded border border-input bg-surface text-primary text-sm font-mono uppercase"
          />
          <button
            type="button"
            onClick={handleSuggest}
            disabled={!suggestion}
            className="lp-btn"
            style={{ padding: '6px 14px', fontSize: 13 }}
            title={suggestion ? `Gợi ý: ${suggestion}` : 'Nhập domain trước để gợi ý'}
          >
            Gợi ý{suggestion ? `: ${suggestion}` : ''}
          </button>
        </div>
        <HintLine hint={codeHint} />
      </div>

      {submitErr && (
        <div className="text-sm text-red-500 border border-red-500/40 bg-red-500/5 px-3 py-2 rounded">
          {submitErr}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={!canSubmit}
          className="lp-btn lp-btn-primary"
          style={{ padding: '8px 20px', fontSize: 14 }}
        >
          {submitting ? 'Đang tạo…' : 'Tạo dự án'}
        </button>
        <a
          href="/affiliate-offers"
          className="text-sm text-secondary hover:text-primary"
        >
          Huỷ
        </a>
        {checking && <span className="text-xs text-secondary">Đang kiểm…</span>}
      </div>
    </form>
  );
}

function HintLine({ hint }: { hint: { text: string; kind: 'ok' | 'err' | 'idle' } }) {
  if (!hint.text) return null;
  const cls =
    hint.kind === 'err'
      ? 'text-red-500'
      : hint.kind === 'ok'
      ? 'text-green-500'
      : 'text-secondary';
  return <p className={`text-xs mt-1 ${cls}`}>{hint.text}</p>;
}

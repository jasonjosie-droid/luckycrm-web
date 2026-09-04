'use client';

// K7d + K7e · TẠO DỰ ÁN · form client
//   K7d (2026-08-17 · D112 · D99 vế 3): 3 ô — domain / tên / mã
//   K7e (2026-08-17 · D113):
//     V1 · trim domain lúc rời ô (onBlur) — KHÔNG chạy giữa lúc gõ
//     V2 · gợi ý tên (suggestOfferName)
//     V3 · cờ dirty — sửa tên rồi đổi domain ⇒ giữ tên (D113d "không cản trở")
//     V5 · dán hàng loạt — vùng riêng cùng trang, xem trước rồi tạo tuần tự
//          Bulk KHÔNG dropdown Taxonomy (LUẬT MẸ · guard (b) K7d canh)
//          Bulk KHÔNG đặt projectCode (D113e — sinh mã tự động sẽ đụng cướp họ)
//          Bulk dùng LẠI POST /api/offers · KHÔNG mọc route mới
//
// CẤM prompt()/confirm() — inline error hint (D99 · D92 tiền lệ).

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { normalizeDomain } from '@/lib/domain-normalize.mjs';
import {
  suggestOfferName,
  applyDomainBlur,
} from '@/lib/offers/suggest-offer-name.mjs';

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

type Mode = 'single' | 'bulk';

export function NewOfferForm({ initialDomain }: { initialDomain: string }) {
  const [mode, setMode] = useState<Mode>('single');
  return (
    <div className="space-y-4">
      <ModeSwitch mode={mode} onChange={setMode} />
      {mode === 'single'
        ? <SingleForm initialDomain={initialDomain} />
        : <BulkForm />}
    </div>
  );
}

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const btn = (m: Mode, label: string, hint: string) => (
    <button
      type="button"
      onClick={() => onChange(m)}
      aria-pressed={mode === m}
      className={'flex-1 px-3 py-2 rounded border text-sm text-left ' + (
        mode === m
          ? 'border-primary bg-primary/5 text-primary'
          : 'border-input bg-surface text-secondary hover:text-primary'
      )}
    >
      <div className="font-medium">{label}</div>
      <div className="text-xs text-secondary mt-0.5">{hint}</div>
    </button>
  );
  return (
    <div className="flex gap-2">
      {btn('single', 'Đơn lẻ', 'Tạo 1 dự án · nhập mã, tên, domain')}
      {btn('bulk', 'Dán hàng loạt', 'Nhiều domain 1 lượt · xem trước rồi tạo')}
    </div>
  );
}

// ─── SINGLE FORM (K7d + K7e V1/V2/V3) ─────────────────────────────────────────

function SingleForm({ initialDomain }: { initialDomain: string }) {
  const router = useRouter();
  const [domain, setDomain] = useState(initialDomain);
  const [offerName, setOfferName] = useState('');
  const [nameDirty, setNameDirty] = useState(false); // K7e V3 · D113d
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

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runCheck(domain, code.trim().toUpperCase()), 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [domain, code, runCheck]);

  const codeUpper = code.trim().toUpperCase();

  const codeValid = codeUpper === '' || check?.codeOk === true;
  const domainValid = domain.trim() !== '' && (check?.domainOk === true || check?.domainOk === null);
  const canSubmit = !submitting && !checking && domainValid && codeValid;

  const suggestion = check?.suggestion || null;
  const handleSuggest = () => { if (suggestion) setCode(suggestion); };

  // K7e V1+V3 · rời ô domain (blur) → trim + auto-suggest name (nếu chưa dirty).
  // KHÔNG chạy trong onChange — gõ `www.` giữa chừng sẽ nuốt cả `www.` (D113d).
  const handleDomainBlur = () => {
    const next = applyDomainBlur({ currentName: offerName, nameDirty, newDomain: domain });
    if (next.domain !== domain) setDomain(next.domain);
    if (next.name !== offerName) setOfferName(next.name);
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
      router.push(`/affiliate-offers/${data.offer.id}?tab=profile`);
    } catch (err) {
      setSubmitErr((err as Error).message || 'Lỗi mạng.');
      setSubmitting(false);
    }
  };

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
          onBlur={handleDomainBlur}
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
          onChange={(e) => { setOfferName(e.target.value); setNameDirty(true); }}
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
            style={{ padding: 'var(--sp-2b) var(--sp-4)', fontSize: 13 }}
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
          style={{ padding: 'var(--sp-3) var(--sp-6)', fontSize: 14 }}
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

// ─── BULK FORM (K7e V5 · D113e) ───────────────────────────────────────────────
// XEM TRƯỚC → CHỌN → TẠO TUẦN TỰ. Không transaction (D113e). Bulk KHÔNG đặt
// projectCode. Ghi TỪNG DÒNG, báo rõ mỗi dòng bỏ vì lý do gì. Đường ghi = POST
// /api/offers (dùng lại · V6c cấm route mới).

type BulkStatus = 'new' | 'dupe_in_paste' | 'exists' | 'invalid';
type BulkOutcome = 'created' | 'skipped' | 'error';

type BulkRow = {
  raw: string;
  domain: string;
  name: string;
  status: BulkStatus;
  reason: string;
  create: boolean;
  outcome?: BulkOutcome;
  outcomeMsg?: string;
  createdId?: number;
};

function statusLabel(s: BulkStatus): string {
  return s === 'new' ? 'Mới'
    : s === 'dupe_in_paste' ? 'Trùng trong danh sách dán'
    : s === 'exists' ? 'Đã tồn tại'
    : 'Không hợp lệ';
}

function BulkForm() {
  const [raw, setRaw] = useState('');
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [previewing, setPreviewing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [summary, setSummary] = useState<{ created: number; skipped: number; errors: number } | null>(null);

  const parseAndPreview = async () => {
    setPreviewing(true);
    setSummary(null);
    // Tách theo dòng, trim, bỏ dòng rỗng.
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    // Normalize + suggest name TỪNG DÒNG.
    const initial: BulkRow[] = lines.map((line) => {
      const d = normalizeDomain(line) ?? '';
      const s = suggestOfferName(line);
      return {
        raw: line,
        domain: d,
        name: (s ?? d) || line,
        status: d ? 'new' : 'invalid',
        reason: d ? '' : 'domain rỗng sau trim',
        create: !!d,
      };
    });
    // Khử trùng trong chính danh sách dán — dòng đầu 'new', dòng sau 'dupe_in_paste'.
    const seen = new Map<string, number>();
    for (let i = 0; i < initial.length; i++) {
      const r = initial[i];
      if (r.status !== 'new') continue;
      const key = r.domain.toLowerCase();
      const firstIdx = seen.get(key);
      if (firstIdx !== undefined) {
        initial[i] = {
          ...r,
          status: 'dupe_in_paste',
          reason: `trùng dòng ${firstIdx + 1} trong danh sách dán`,
          create: false,
        };
      } else {
        seen.set(key, i);
      }
    }
    // Tra 'exists' song song qua code-check (chỉ đọc, race-safe).
    await Promise.all(initial.map(async (r, i) => {
      if (initial[i].status !== 'new') return;
      try {
        const res = await fetch(`/api/offers/code-check?domain=${encodeURIComponent(r.domain)}`, {
          method: 'GET',
          credentials: 'same-origin',
        });
        const data = (await res.json()) as CheckResult;
        if (data.domainOk === false && data.domainConflict) {
          initial[i] = {
            ...initial[i],
            status: 'exists',
            reason: `đã có dự án #${data.domainConflict.id} "${data.domainConflict.offerName}"`,
            create: false,
          };
        }
      } catch {
        // Không lấy được check ⇒ giữ 'new'; nếu domain đã tồn tại thật, POST sẽ 409.
      }
    }));
    setRows(initial);
    setPreviewing(false);
  };

  const toggleCreate = (idx: number, val: boolean) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, create: val } : r)));
  };
  const editName = (idx: number, val: string) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, name: val } : r)));
  };

  const selectedCount = rows.filter((r) => r.create && !r.outcome).length;

  const createSelected = async () => {
    setCreating(true);
    let created = 0, skipped = 0, errors = 0;
    const working: BulkRow[] = rows.map((r) => ({ ...r }));
    for (let i = 0; i < working.length; i++) {
      const r = working[i];
      if (!r.create) {
        if (r.status !== 'new' && !r.outcome) {
          skipped++;
          working[i] = { ...r, outcome: 'skipped', outcomeMsg: r.reason || 'không tick' };
        }
        continue;
      }
      if (r.outcome) continue;
      try {
        const res = await fetch('/api/offers', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            landingDomain: r.domain,
            offerName: r.name.trim(),
            // KHÔNG projectCode — D113e (bulk để trống)
          }),
        });
        const data = (await res.json()) as CreateResult;
        if (res.ok && data.ok && data.offer?.id) {
          created++;
          working[i] = { ...r, outcome: 'created', createdId: data.offer.id };
        } else {
          errors++;
          const msg = data.message || data.error || 'lỗi không rõ';
          working[i] = { ...r, outcome: 'error', outcomeMsg: msg };
        }
      } catch (e) {
        errors++;
        working[i] = { ...r, outcome: 'error', outcomeMsg: (e as Error).message || 'lỗi mạng' };
      }
      // Cập nhật UI mỗi dòng để user thấy progress.
      setRows([...working]);
    }
    setSummary({ created, skipped, errors });
    setCreating(false);
  };

  return (
    <div className="card p-5 space-y-4">
      <div>
        <label htmlFor="k7e-bulk-raw" className="block text-sm font-medium text-primary mb-1">
          Danh sách domain
        </label>
        <textarea
          id="k7e-bulk-raw"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          rows={8}
          placeholder={`Mỗi dòng 1 domain — VD:\nscispace.com\nhttps://www.everbee.io\nshop.watt-cycle.com`}
          className="w-full px-3 py-2 rounded border border-input bg-surface text-primary text-sm font-mono"
        />
        <p className="text-xs text-secondary mt-1">
          Bulk KHÔNG đặt mã dự án — mã đặt sau ở tab Profile của mỗi dự án.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={parseAndPreview}
          disabled={previewing || !raw.trim() || creating}
          className="lp-btn"
          style={{ padding: 'var(--sp-2b) var(--sp-4)', fontSize: 13 }}
        >
          {previewing ? 'Đang xem trước…' : 'Xem trước'}
        </button>
        {rows.length > 0 && !summary && (
          <button
            type="button"
            onClick={createSelected}
            disabled={creating || selectedCount === 0}
            className="lp-btn lp-btn-primary"
            style={{ padding: 'var(--sp-2b) var(--sp-4)', fontSize: 13 }}
          >
            {creating ? 'Đang tạo…' : `Tạo ${selectedCount} dự án`}
          </button>
        )}
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="lp-table w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-input text-left">
                <th className="py-2 pr-2 font-medium text-secondary">#</th>
                <th className="py-2 pr-2 font-medium text-secondary">Domain</th>
                <th className="py-2 pr-2 font-medium text-secondary">Tên gợi ý</th>
                <th className="py-2 pr-2 font-medium text-secondary">Trạng thái</th>
                <th className="py-2 pr-2 font-medium text-secondary">Tạo</th>
                <th className="py-2 pr-2 font-medium text-secondary">Kết quả</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-input/50 align-top">
                  <td className="py-2 pr-2 text-xs text-secondary font-mono">{i + 1}</td>
                  <td className="py-2 pr-2 font-mono text-xs">
                    {r.domain || <em className="text-red-500">rỗng · {r.raw}</em>}
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) => editName(i, e.target.value)}
                      disabled={!!r.outcome || !r.create}
                      className="w-full px-2 py-1 rounded border border-input bg-surface text-primary text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2 text-xs">
                    <span className={r.status === 'new' ? 'text-green-500' : r.status === 'invalid' ? 'text-red-500' : 'text-secondary'}>
                      {statusLabel(r.status)}
                    </span>
                    {r.reason && <div className="text-xs text-secondary mt-0.5">{r.reason}</div>}
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="checkbox"
                      className="lp-checkbox"
                      checked={r.create}
                      disabled={r.status === 'invalid' || !!r.outcome}
                      onChange={(e) => toggleCreate(i, e.target.checked)}
                    />
                  </td>
                  <td className="py-2 pr-2 text-xs">
                    {r.outcome === 'created' && (
                      <a href={`/affiliate-offers/${r.createdId}?tab=profile`} className="text-green-500 hover:underline">
                        Tạo #{r.createdId}
                      </a>
                    )}
                    {r.outcome === 'error' && <span className="text-red-500">Lỗi: {r.outcomeMsg}</span>}
                    {r.outcome === 'skipped' && <span className="text-secondary">— bỏ ({r.outcomeMsg})</span>}
                    {!r.outcome && <span className="text-secondary">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {summary && (
        <div className="text-sm border border-input rounded p-3 bg-surface/50">
          Tạo <strong className="text-green-500">{summary.created}</strong> ·
          bỏ <strong className="text-secondary"> {summary.skipped}</strong> ·
          lỗi <strong className="text-red-500"> {summary.errors}</strong>.
          <span className="text-xs text-secondary ml-2">Chi tiết từng dòng ở bảng trên.</span>
        </div>
      )}
    </div>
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
  return <p className={'text-xs mt-1 ' + cls}>{hint.text}</p>;
}

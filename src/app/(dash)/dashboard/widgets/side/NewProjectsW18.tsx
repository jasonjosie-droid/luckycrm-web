// W18 · New projects feed (24h window).

import type { NewProjectRow } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';
import { Icon } from '@/components/shell/icons';

const SOURCE_CLASS: Record<string, string> = {
  UPPROMOTE: 'bg-status-info-bg text-status-info-fg',
  GOAFFPRO:  'bg-status-good-bg text-status-good-fg',
  /* L1 fix (2026-08-08): REWARDFUL 3rd source — accent tint chip data.
     nav-active-* là vai trò ĐIỀU HƯỚNG, không mượn cho chip dữ liệu (K1 lesson).
     action-quiet-bg/fg (accent-100/accent-800) là "chip accent nhạt" đúng semantic. */
  REWARDFUL: 'bg-action-quiet-bg text-action-quiet-fg',
};
const SOURCE_LABEL: Record<string, string> = {
  UPPROMOTE: 'UP',
  GOAFFPRO:  'GA',
  REWARDFUL: 'RW',
};

export default function NewProjectsW18({ projects }: { projects: NewProjectRow[] }) {
  return (
    <section
      aria-labelledby="w18-title"
      className="bg-surface-panel border border-decorative rounded-xl flex flex-col min-h-[500px] xl:min-h-[500px] md:min-h-[420px] max-md:min-h-[340px]"
    >
      <header className="px-4 py-3 border-b border-decorative flex justify-between items-center gap-2">
        <h2 id="w18-title" className="text-sm font-semibold text-primary inline-flex items-center gap-1.5">
          <Icon name="add_circle" size={14} /> New Offers · last 24h
        </h2>
        <span className="text-[11px] text-secondary">{projects.length}</span>
      </header>
      <ul className="flex-1 overflow-y-auto max-h-[460px] list-none">
        {projects.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-secondary italic">Crawler chưa phát hiện project mới trong 24h qua</li>
        ) : (
          projects.map((p) => {
            /* L2 fix: fallback source unknown → utility Tier 2. */
            const cls = SOURCE_CLASS[p.source] ?? 'bg-surface-raised text-secondary';
            const lbl = SOURCE_LABEL[p.source] ?? p.source.slice(0, 2);
            const payout = p.payoutAmount != null
              ? p.payoutModel === 'CPS' ? `${p.payoutModel} ${p.payoutAmount}%` : `${p.payoutModel} $${p.payoutAmount}`
              : p.payoutModel;
            return (
              <li key={p.id} className="px-3.5 py-2.5 border-b border-subtle last:border-b-0 text-xs text-primary">
                <div className="flex items-center gap-1.5">
                  <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${cls}`}>{lbl}</span>
                  <b className="text-primary truncate">{p.landingDomain || p.offerName}</b>
                  <span className="ml-auto text-[10px] text-secondary tabular-nums">{payout}</span>
                </div>
                <div className="text-[10px] text-secondary mt-0.5 truncate">
                  {p.offerName} · {fmtRel(p.discoveredAt)}
                </div>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}

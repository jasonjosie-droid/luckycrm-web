// W18 · New projects feed (24h window).

import type { NewProjectRow } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';

const SOURCE_CLASS: Record<string, string> = {
  UPPROMOTE: 'bg-sky-100 text-sky-800',
  GOAFFPRO:  'bg-emerald-100 text-emerald-800',
  REWARDFUL: 'bg-purple-100 text-purple-800',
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
      className="bg-dash-panel border border-dash-border rounded-xl flex flex-col min-h-[500px] xl:min-h-[500px] md:min-h-[420px] max-md:min-h-[340px]"
    >
      <header className="px-4 py-3 border-b border-dash-border flex justify-between items-center gap-2">
        <h2 id="w18-title" className="text-sm font-semibold text-dash-ink-strong">
          <span aria-hidden>🆕</span> Dự án mới 24h
        </h2>
        <span className="text-[11px] text-dash-muted">{projects.length}</span>
      </header>
      <ul className="flex-1 overflow-y-auto max-h-[460px] list-none">
        {projects.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-dash-muted italic">Crawler chưa phát hiện project mới trong 24h qua</li>
        ) : (
          projects.map((p) => {
            const cls = SOURCE_CLASS[p.source] ?? 'bg-stone-200 text-stone-700';
            const lbl = SOURCE_LABEL[p.source] ?? p.source.slice(0, 2);
            const payout = p.payoutAmount != null
              ? p.payoutModel === 'CPS' ? `${p.payoutModel} ${p.payoutAmount}%` : `${p.payoutModel} $${p.payoutAmount}`
              : p.payoutModel;
            return (
              <li key={p.id} className="px-3.5 py-2.5 border-b border-dash-border-soft last:border-b-0 text-xs text-dash-ink">
                <div className="flex items-center gap-1.5">
                  <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${cls}`}>{lbl}</span>
                  <b className="text-dash-ink-strong truncate">{p.landingDomain || p.offerName}</b>
                  <span className="ml-auto text-[10px] text-dash-muted tabular-nums">{payout}</span>
                </div>
                <div className="text-[10px] text-dash-muted mt-0.5 truncate">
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

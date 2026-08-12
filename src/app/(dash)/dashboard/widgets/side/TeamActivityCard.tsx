// Side · Team activity feed. Sourced from SyncLog for now (proxy for team
// motion). Employee name attribution is a Dashboard v1.5 enhancement.

import type { TeamActivityRow } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';
import { Icon } from '@/components/shell/icons';

function initial(name: string): string {
  const n = name.trim();
  if (!n) return '?';
  return n.charAt(0).toUpperCase();
}

export default function TeamActivityCard({ rows }: { rows: TeamActivityRow[] }) {
  return (
    <section
      aria-labelledby="team-title"
      className="bg-surface-panel border border-decorative rounded-xl flex flex-col min-h-[500px] xl:min-h-[500px] md:min-h-[420px] max-md:min-h-[340px]"
    >
      <header className="px-4 py-3 border-b border-decorative flex justify-between items-center gap-2">
        <h2 id="team-title" className="text-sm font-semibold text-primary inline-flex items-center gap-1.5">
          <Icon name="wave" size={14} /> Team activity
        </h2>
        <span className="text-[11px] text-secondary">live</span>
      </header>
      <ul className="flex-1 overflow-y-auto max-h-[460px] list-none">
        {rows.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-secondary italic">Chưa có hoạt động trong 24h</li>
        ) : (
          rows.map((r, i) => (
            <li key={`${r.action}-${r.at}-${i}`} className="px-3.5 py-2.5 border-b border-subtle last:border-b-0 flex gap-2 items-start text-xs">
              <span aria-hidden className="w-6 h-6 rounded-full bg-nav-active text-nav-active-fg flex items-center justify-center text-[11px] font-semibold flex-shrink-0">
                {initial(r.employeeName || r.action)}
              </span>
              <div className="flex-1 min-w-0 text-primary">
                <div className="truncate">{r.action}{r.targetLabel && <> · <span className="text-secondary">{r.targetLabel}</span></>}</div>
                <div className="text-[10px] text-secondary mt-0.5">{fmtRel(r.at)}</div>
              </div>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

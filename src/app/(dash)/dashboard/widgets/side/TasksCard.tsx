// Side · Tasks card. Simple task list from payload.side.tasks.

import type { SideTask } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';
import { Icon } from '@/components/shell/icons';

const PRIO_CLASS: Record<SideTask['priority'], string> = {
  HIGH: 'bg-badge-bad text-white',
  MED:  'bg-badge-warn text-white',
  LOW:  'bg-badge-info text-white',
};

export default function TasksCard({ tasks }: { tasks: SideTask[] }) {
  return (
    <section
      aria-labelledby="tasks-title"
      className="bg-surface-panel border border-decorative rounded-box flex flex-col min-h-[500px] xl:min-h-[500px] md:min-h-[420px] max-md:min-h-[340px]"
    >
      <header className="px-4 py-3 border-b border-decorative flex justify-between items-center gap-2">
        <h2 id="tasks-title" className="text-sm font-semibold text-primary inline-flex items-center gap-1.5">
          <Icon name="checklist" size={14} /> Tasks ({tasks.length})
        </h2>
        <a href="/employees/tasks" className="text-[11px] text-link hover:underline min-h-[24px] inline-flex items-center">Tất cả →</a>
      </header>
      <ul className="flex-1 overflow-y-auto max-h-[460px] list-none">
        {tasks.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-secondary italic">Không có task đang mở</li>
        ) : (
          tasks.map((t) => (
            <li key={t.id} className="px-3.5 py-2 border-b border-subtle flex gap-2 items-start last:border-b-0">
              <span
                aria-hidden
                className="w-4 h-4 mt-0.5 border-[1.5px] border-decorative rounded-selector bg-surface-page flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs text-primary truncate">{t.title}</div>
                <div className="text-[10px] text-secondary mt-0.5 flex items-center gap-1.5">
                  <span className={'text-2xs font-semibold px-1.5 py-0.5 rounded ' + PRIO_CLASS[t.priority]}>
                    {t.priority}
                  </span>
                  · <span>{t.assigneeName || '—'}</span>
                  {t.dueAt && <> · <span>{fmtRel(t.dueAt)}</span></>}
                </div>
              </div>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

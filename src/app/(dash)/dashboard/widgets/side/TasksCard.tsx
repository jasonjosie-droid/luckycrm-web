// Side · Tasks card. Simple task list from payload.side.tasks.

import type { SideTask } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';

const PRIO_CLASS: Record<SideTask['priority'], string> = {
  HIGH: 'bg-dash-bad text-white',
  MED:  'bg-dash-warn text-dash-ink-strong',
  LOW:  'bg-dash-info text-white',
};

export default function TasksCard({ tasks }: { tasks: SideTask[] }) {
  return (
    <section
      aria-labelledby="tasks-title"
      className="bg-dash-panel border border-dash-border rounded-xl flex flex-col min-h-[500px] xl:min-h-[500px] md:min-h-[420px] max-md:min-h-[340px]"
    >
      <header className="px-4 py-3 border-b border-dash-border flex justify-between items-center gap-2">
        <h2 id="tasks-title" className="text-sm font-semibold text-dash-ink-strong">
          <span aria-hidden>📋</span> Nhiệm vụ ({tasks.length})
        </h2>
        <a href="/tasks" className="text-[11px] text-dash-accent hover:underline min-h-[24px] inline-flex items-center">Tất cả →</a>
      </header>
      <ul className="flex-1 overflow-y-auto max-h-[460px] list-none">
        {tasks.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-dash-muted italic">Không có task đang mở</li>
        ) : (
          tasks.map((t) => (
            <li key={t.id} className="px-3.5 py-2.5 border-b border-dash-border-soft flex gap-2.5 items-start last:border-b-0">
              <span
                aria-hidden
                className="w-4 h-4 mt-0.5 border-[1.5px] border-dash-border rounded-sm bg-dash-bg flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs text-dash-ink truncate">{t.title}</div>
                <div className="text-[10px] text-dash-muted mt-0.5 flex items-center gap-1.5">
                  <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${PRIO_CLASS[t.priority]}`}>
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

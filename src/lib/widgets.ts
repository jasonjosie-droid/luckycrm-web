export type WidgetSize = 'sm' | 'md' | 'lg' | 'xl';
export type WidgetDef = {
  id: string;
  title: string;
  description: string;
  category: 'stat' | 'chart' | 'list';
  size: WidgetSize;
};

export const WIDGET_CATALOG: WidgetDef[] = [
  { id: 'stat-accounts',        title: 'Tổng accounts',              description: 'Đếm CID theo status',                  category: 'stat',  size: 'sm' },
  { id: 'stat-alerts-open',     title: 'Alerts đang mở',             description: 'Đếm alerts theo severity',             category: 'stat',  size: 'sm' },
  { id: 'stat-spend-today',     title: 'Spend hôm nay',              description: 'Tổng cost tất cả campaign hôm nay',    category: 'stat',  size: 'sm' },
  { id: 'stat-active-campaigns',title: 'Campaigns đang chạy',        description: 'Đếm campaign ENABLED',                 category: 'stat',  size: 'sm' },
  { id: 'chart-spend-7d',       title: 'Spend 7 ngày',               description: 'Area chart tổng cost 7 ngày qua',      category: 'chart', size: 'lg' },
  { id: 'chart-alerts-severity',title: 'Alerts theo severity',       description: 'Bar chart CRITICAL / HIGH / MEDIUM / LOW', category: 'chart', size: 'md' },
  { id: 'list-top-spenders',    title: 'Top 5 spenders',             description: 'CID chi tiêu cao nhất 30 ngày',        category: 'list',  size: 'md' },
  { id: 'list-recent-alerts',   title: 'Alerts gần nhất',            description: '10 alert mới nhất',                    category: 'list',  size: 'md' },
  { id: 'list-my-tasks',        title: 'Task của tôi',               description: 'Task đang OPEN gán cho tôi',           category: 'list',  size: 'md' },
  { id: 'list-overdue-tasks',   title: 'Task quá hạn',               description: 'Toàn tổ chức, quá dueDate',            category: 'list',  size: 'md' },
  { id: 'list-recent-syncs',    title: 'Sync log gần nhất',          description: '10 sync log từ extension',             category: 'list',  size: 'md' },
  { id: 'stat-devices-online',  title: 'Extension devices',          description: 'Đếm device active 24h qua',            category: 'stat',  size: 'sm' },
];

export const DEFAULT_LAYOUT = [
  'stat-accounts', 'stat-alerts-open', 'stat-spend-today', 'stat-active-campaigns',
  'chart-spend-7d', 'chart-alerts-severity',
  'list-recent-alerts', 'list-top-spenders',
];

export function parseLayout(raw: string | null | undefined): string[] {
  if (!raw) return DEFAULT_LAYOUT;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return DEFAULT_LAYOUT;
    const validIds = new Set(WIDGET_CATALOG.map((w) => w.id));
    const filtered = arr.filter((id) => typeof id === 'string' && validIds.has(id));
    return filtered.length > 0 ? filtered : DEFAULT_LAYOUT;
  } catch { return DEFAULT_LAYOUT; }
}

export function widgetById(id: string): WidgetDef | undefined {
  return WIDGET_CATALOG.find((w) => w.id === id);
}

export const SIZE_COLS: Record<WidgetSize, string> = {
  sm: 'col-span-1',
  md: 'col-span-1 md:col-span-2',
  lg: 'col-span-1 md:col-span-2 lg:col-span-3',
  xl: 'col-span-1 md:col-span-2 lg:col-span-4',
};

import { prisma } from './db';

const LEVEL_LADDER = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500, 5500, 7000, 9000, 12000, 16000, 22000];

export type EmployeeStanding = {
  employeeId: number;
  name: string;
  xp: number;
  level: number;
  nextLevelXp: number | null;
  progress: number;
  badges: Array<{ key: string; name: string; icon: string | null; points: number; rarity: string }>;
  breakdown: { tasks: number; tasksOnTime: number; goals: number; attendance: number; overdueP: number; manual: number; badges: number };
};

export function levelFromXp(xp: number): { level: number; current: number; next: number | null; progress: number } {
  for (let i = LEVEL_LADDER.length - 1; i >= 0; i--) {
    if (xp >= LEVEL_LADDER[i]) {
      const level = i + 1;
      const current = LEVEL_LADDER[i];
      const next = LEVEL_LADDER[i + 1] ?? null;
      const progress = next ? Math.min(100, ((xp - current) / (next - current)) * 100) : 100;
      return { level, current, next, progress };
    }
  }
  return { level: 1, current: 0, next: LEVEL_LADDER[1], progress: 0 };
}

export async function computeStanding(employeeId: number): Promise<EmployeeStanding | null> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      tasks: { select: { status: true, completedAt: true, dueDate: true } },
      goals: true,
      attendance: { select: { status: true } },
      badges: { include: { badge: true } },
      xpLogs: true,
    },
  });
  if (!employee) return null;

  const today = new Date().toISOString().slice(0, 10);
  const tasksDone = employee.tasks.filter((t) => t.status === 'DONE').length;
  const tasksOnTime = employee.tasks.filter((t) => t.status === 'DONE' && t.completedAt && t.dueDate && new Date(t.completedAt).toISOString().slice(0, 10) <= t.dueDate).length;
  const overdueCount = employee.tasks.filter((t) => t.status !== 'DONE' && t.status !== 'CANCELED' && t.dueDate && t.dueDate < today).length;
  const goalsAchieved = employee.goals.length;
  const attendanceDays = employee.attendance.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
  const badgePoints = employee.badges.reduce((s, eb) => s + eb.badge.points, 0);
  const manualXp = employee.xpLogs.filter((x) => x.reason === 'MANUAL').reduce((s, x) => s + x.points, 0);

  const breakdown = {
    tasks: tasksDone * 10,
    tasksOnTime: tasksOnTime * 5,
    goals: goalsAchieved * 30,
    attendance: attendanceDays * 5,
    overdueP: overdueCount * -5,
    manual: manualXp,
    badges: badgePoints,
  };
  const xp = Math.max(0, breakdown.tasks + breakdown.tasksOnTime + breakdown.goals + breakdown.attendance + breakdown.overdueP + breakdown.manual + breakdown.badges);
  const lvl = levelFromXp(xp);

  return {
    employeeId: employee.id,
    name: employee.name,
    xp,
    level: lvl.level,
    nextLevelXp: lvl.next,
    progress: lvl.progress,
    badges: employee.badges.map((eb) => ({ key: eb.badge.key, name: eb.badge.name, icon: eb.badge.icon, points: eb.badge.points, rarity: eb.badge.rarity })),
    breakdown,
  };
}

// go-live-3f X4: scope leaderboard by workspace. Session optional (cron = all).
export async function leaderboard(session?: import('./auth').Session | null): Promise<EmployeeStanding[]> {
  const { scopeWorkspaceId } = await import('./ws-scope');
  const ws = session ? await scopeWorkspaceId(session) : undefined;
  const employees = await prisma.employee.findMany({
    where: { status: 'ACTIVE', ...(ws === undefined ? {} : { workspaceId: ws }) },
    select: { id: true },
  });
  const standings = await Promise.all(employees.map((e) => computeStanding(e.id)));
  return standings.filter((s): s is EmployeeStanding => s !== null).sort((a, b) => b.xp - a.xp);
}

export async function autoEvaluateBadges(employeeId: number, awardedById: number | null): Promise<number> {
  const badges = await prisma.badge.findMany({ where: { autoRule: { not: null } } });
  if (badges.length === 0) return 0;
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      tasks: { select: { status: true } },
      goals: true,
      attendance: { select: { status: true } },
      badges: true,
    },
  });
  if (!employee) return 0;
  const tasksDone = employee.tasks.filter((t) => t.status === 'DONE').length;
  const owned = new Set(employee.badges.map((b) => b.badgeId));
  let granted = 0;
  for (const b of badges) {
    if (owned.has(b.id)) continue;
    let qualifies = false;
    if (b.autoRule === 'tasks>=10') qualifies = tasksDone >= 10;
    else if (b.autoRule === 'tasks>=50') qualifies = tasksDone >= 50;
    else if (b.autoRule === 'tasks>=100') qualifies = tasksDone >= 100;
    else if (b.autoRule === 'goals>=1') qualifies = employee.goals.length >= 1;
    else if (b.autoRule === 'attendance>=20') qualifies = employee.attendance.length >= 20;
    if (qualifies) {
      await prisma.employeeBadge.create({ data: { employeeId, badgeId: b.id, awardedById, note: 'auto-rule:' + b.autoRule } });
      granted++;
    }
  }
  return granted;
}

export const DEFAULT_BADGES = [
  { key: 'FIRST_TASK',    name: 'First Task',     icon: '🌱', points: 10,  rarity: 'COMMON',    autoRule: null },
  { key: 'TASK_TEN',      name: 'Task Apprentice', icon: '✨', points: 30,  rarity: 'COMMON',    autoRule: 'tasks>=10' },
  { key: 'TASK_FIFTY',    name: 'Task Veteran',    icon: '⚔️', points: 100, rarity: 'RARE',      autoRule: 'tasks>=50' },
  { key: 'TASK_HUNDRED',  name: 'Task Master',     icon: '👑', points: 250, rarity: 'EPIC',      autoRule: 'tasks>=100' },
  { key: 'GOAL_HUNTER',   name: 'Goal Hunter',     icon: '🎯', points: 50,  rarity: 'RARE',      autoRule: 'goals>=1' },
  { key: 'STEADY',        name: 'Steady Hands',    icon: '🕐', points: 50,  rarity: 'COMMON',    autoRule: 'attendance>=20' },
  { key: 'TOP_PERFORMER', name: 'Top Performer',   icon: '🏆', points: 200, rarity: 'LEGENDARY', autoRule: null },
  { key: 'ZERO_OVERDUE',  name: 'Zero Overdue',    icon: '🛡️', points: 100, rarity: 'EPIC',      autoRule: null },
];

export async function seedDefaultBadges(): Promise<number> {
  let inserted = 0;
  for (const b of DEFAULT_BADGES) {
    const existing = await prisma.badge.findUnique({ where: { key: b.key } });
    if (existing) continue;
    await prisma.badge.create({ data: b });
    inserted++;
  }
  return inserted;
}

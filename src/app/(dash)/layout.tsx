import { redirect } from 'next/navigation';
import DashChrome from '@/components/shell/DashChrome';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace, listMemberships } from '@/lib/workspace';
import { listGrantedHrefs } from '@/lib/entitlements';
import { getViewMode } from '@/lib/view-mode';
import { getGrantedPermissions } from '@/lib/permissions/server';
import { PERMISSIONS_TOOLS } from '@/lib/permissions/registry';

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  if (!workspace && !session.isElevated) {
    const memberships = await listMemberships(session.sub);
    if (memberships.length === 0) redirect('/limbo');
  }
  const [grantedHrefs, grantedPerms, viewMode] = await Promise.all([
    listGrantedHrefs(workspace?.id ?? null, !!session.isElevated),
    getGrantedPermissions(session),
    getViewMode(session),
  ]);
  // K1a-NAV6 V3 (D067·D044·D183): subset của PERMISSIONS_TOOLS (7 keys) cấp cho
  // user tại workspace hiện tại. Nav filter dùng để: (i) ẩn section Tools nếu
  // vắng `tools_menu` · (ii) ẩn từng gated tool item nếu vắng permKey tương ứng.
  // Ranh giới: getGrantedPermissions là server-only (Prisma). PermissionKey là
  // string tại wire boundary — RULE-7 nav-data.ts client-safe.
  const toolPermKeySet = new Set<string>(PERMISSIONS_TOOLS);
  const grantedToolPermKeys = grantedPerms.filter((k) => toolPermKeySet.has(k));
  return (
    <DashChrome
      session={{ name: session.name, role: workspace?.role ?? (session.isElevated ? 'SYSTEM' : session.role), isElevated: session.isElevated }}
      workspace={workspace ? { id: workspace.id, name: workspace.name } : null}
      grantedHrefs={grantedHrefs}
      grantedToolPermKeys={grantedToolPermKeys}
      // K3c-ACT-UI (D297·D301·D067 Lối B): full user permKey set for
      // NavItem.overrideByPermKey check (activity_log on /management).
      grantedPermKeys={grantedPerms}
      viewMode={viewMode}
    >
      {children}
    </DashChrome>
  );
}

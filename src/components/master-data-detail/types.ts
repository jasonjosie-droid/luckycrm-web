// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · shared component types
//
// Consumer discipline: pass `variant: 'app' | 'aac' | 'aod'` at every call
// site (D440 PATH-B · R-TOK-01). Emission class prefix is derived from
// variant · β/γ author route CSS bodies at `.app-*` / `.aac-*` scope.

import type { MSIconName } from '@/components/shell/icons';

export type Variant = 'app' | 'aac' | 'aod';

export type AvatarHue = 'violet' | 'cyan' | 'orange' | 'green' | 'rose' | 'amber';

export type KpiHue = 'participations' | 'accounts' | 'reflinks' | 'commission';

export type PillStatus =
  | 'active'
  | 'pending'
  | 'received'
  | 'refunded'
  | 'declined'
  | 'research'
  | 'archived'
  | 'approved'
  | 'rejected';

export type Kind = 'marketplace' | 'self-hosted';

export type TabConfig = {
  id: string;
  label: string;
  icon?: MSIconName;
  badge?: string | number;
  href: string;
};

export type MetaItem = {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
};

export type KpiItem = {
  key: string;
  hue: KpiHue;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: MSIconName;
};

export type HeroKpiItem = {
  label: string;
  value: React.ReactNode;
  unit?: string;
  accent?: boolean;
};

export type OwnerRef = {
  id: number;
  name: string;
  role?: string | null;
};

export type NetworkTab = {
  key: string;
  displayName: string;
  count: number;
  hueSlug: string;
  iconInitials: string;
};

export type RelatedSection = {
  header: string;
  icon?: MSIconName;
  items: Array<{
    icon?: MSIconName;
    label: string;
    value?: React.ReactNode;
    count?: number;
    href?: string;
  }>;
};

export type PersonaSummaryItem = {
  label: string;
  value: React.ReactNode;
  href?: string;
};

export type AuditRow = {
  id: number | string;
  action: string;
  actor: { id: number | null; name: string; email?: string };
  createdAt: string;
  metaJson?: string | null;
  target?: string | null;
  targetId?: string | null;
};

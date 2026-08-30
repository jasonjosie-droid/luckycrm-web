// §K-AXIS-DIAGRAM · kỳ 20260829-lkcrm-v2 · sidecar type declarations (ARCH §5).
// D319 (30/08) SUPERSEDES §K1b 5-slug union: cockpit joined the axis as slug 1
// per D318 + D319 merger of the two prior <nav> elements.

export type StepStatus = 'complete' | 'attention' | 'empty';
export type StepSlug = 'cockpit' | 'profile' | 'ads' | 'commission' | 'cashflow' | 'history';

export interface SpineData {
  offerName: string;
  landingDomain: string;
  payoutModel: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  _count: {
    assignedAccounts: number;
    childOffers: number;
    commissions: number;
  };
}

export interface SpineStep {
  readonly slug: StepSlug;
  readonly label: string;
}

export const SPINE_STEPS: readonly SpineStep[];
export const SPINE_SLUGS: readonly StepSlug[];

export function deriveStepStatus(slug: StepSlug, data: SpineData): StepStatus;

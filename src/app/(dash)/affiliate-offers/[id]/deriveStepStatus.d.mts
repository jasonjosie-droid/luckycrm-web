// §K1b-SPINE · kỳ 20260829-lkcrm-v2 · sidecar type declarations (ARCH §5 · D309
// sidecar pattern nếu whitelist đóng · deriveStepStatus không phải whitelist
// enum nhưng dùng cùng khuôn `.mjs+.d.mts` để test import THẬT).

export type StepStatus = 'complete' | 'attention' | 'empty';
export type StepSlug = 'profile' | 'ads' | 'commission' | 'cashflow' | 'history';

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

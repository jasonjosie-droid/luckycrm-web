// Sidecar cho `pay-responsibility.mjs` — §ACCTYPE-2AXIS · D260.

export type PayResponsibility = 'Ngưỡng' | 'Thanh Toán Đầy Đủ';

export declare const PAY_RESPONSIBILITIES: ReadonlyArray<PayResponsibility>;

export declare function isPayResponsibility(x: unknown): x is PayResponsibility;

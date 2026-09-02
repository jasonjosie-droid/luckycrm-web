// Type sidecar for render-contract.mjs · luật 8e (ARCH §5).

export interface Viewport {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

export interface RenderGuard {
  readonly id: string;
  readonly slug: string;
  readonly measures: string;
}

export const VIEWPORTS: readonly Viewport[];
export const MANDATED_WIDTHS: readonly number[];
export const RENDER_GUARDS: readonly RenderGuard[];

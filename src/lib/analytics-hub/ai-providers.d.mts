export type AiEffort = 'low' | 'med' | 'high' | 'max';
export type AiScopeId = 'ky' | 'kmuc' | 'offer' | 'cid';
export type AiWire = 'claude' | 'gemini' | 'openai';

export interface AiProviderRow {
  id: string;
  wire: AiWire;
  model: string;
  displayName: string;
  defaultEffort: AiEffort;
  isDefault?: boolean;
}

export interface AiScopeRow {
  id: AiScopeId;
  label: string;
  needsSubPicker: boolean;
}

export const AI_EFFORTS: readonly AiEffort[];
export const AI_PROVIDERS: readonly AiProviderRow[];
export const AI_SCOPES: readonly AiScopeRow[];

export function providerById(id: string): AiProviderRow | null;
export function defaultProvider(): AiProviderRow;
export function isValidEffort(v: unknown): v is AiEffort;
export function isValidScopeId(v: unknown): v is AiScopeId;

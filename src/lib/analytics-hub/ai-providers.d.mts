export type AiEffort = 'low' | 'med' | 'high' | 'max';
export type AiEffortLabel = 'Low' | 'Medium' | 'High' | 'Max';
export type AiScopeId = 'all' | 'km' | 'offer' | 'cid';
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

export interface AiDemoRow {
  a: string;
  b: string;
  c: string;
}

export interface AiDemoAnswer {
  text: string;
  rows: readonly AiDemoRow[];
}

export const AI_EFFORTS: readonly AiEffort[];
export const AI_EFFORT_LABELS: Readonly<Record<AiEffort, AiEffortLabel>>;
export const AI_DEFAULT_EFFORT: AiEffort;
export const AI_PROVIDERS: readonly AiProviderRow[];
export const AI_SCOPES: readonly AiScopeRow[];
export const AI_DEFAULT_SCOPE_ID: AiScopeId;
export const AI_DEFAULT_SUB: string;
export const AI_SUBOPTS: Readonly<Record<AiScopeId, readonly string[]>>;
export const AI_DEMO_ANSWER: AiDemoAnswer;

export function providerById(id: string): AiProviderRow | null;
export function defaultProvider(): AiProviderRow;
export function isValidEffort(v: unknown): v is AiEffort;
export function effortLabel(v: AiEffort | string): AiEffortLabel;
export function isValidScopeId(v: unknown): v is AiScopeId;
export function subOptionsForScope(scopeId: AiScopeId | string): readonly string[];

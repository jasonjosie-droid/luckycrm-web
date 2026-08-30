import StatusPill, { type StatusTone } from '@/components/skin/StatusPill';

// K5b V8 · Hex sweep · InsightBadge now delegates to skin/StatusPill (D316 clause 5 nhà chung).
// Tone mapping (semantic role clear · Lối B MIXED tier 1 · OUR tokens):
//   INFO   → neutral (grays)   · WATCH  → warn (amber/orange)
//   ACTION → bad (red-600 tint) · URGENT → bad (red-800 tint via status-bad-fg = --bad-800)
const TONE: Record<string, StatusTone> = {
  INFO:   'neutral',
  WATCH:  'warn',
  ACTION: 'bad',
  URGENT: 'bad',
};

export default function InsightBadge({ severity }: { severity: string }) {
  return <StatusPill tone={TONE[severity] ?? 'neutral'}>{severity}</StatusPill>;
}

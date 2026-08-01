// Domain matcher — reuse owner detection score cho fuzzy match domain ↔ brand/CID.
// Threshold 70 với anchor requirement (giống owner detection).

import { detectOwnerSignals, type OwnerSignals } from '../detectors/owner';

export type MatchCandidate = {
  key: string;                    // ID để callback dùng
  name: string;                   // hiển thị
  domain?: string;
  advertiserName?: string;
};

export type MatchResult = {
  candidate: MatchCandidate;
  score: number;
  matched: boolean;               // score ≥ threshold + anchor
  signals: OwnerSignals;
};

// Rank candidates against a target (brand/domain).
export function rankMatches(
  target: { advertiserName?: string; domain?: string; formats?: string[] },
  candidates: MatchCandidate[],
): MatchResult[] {
  const results: MatchResult[] = candidates.map((c) => {
    const signals = detectOwnerSignals({
      advertiserName: target.advertiserName || c.advertiserName || c.name,
      domain: target.domain || c.domain,
      formats: target.formats,
    });
    return { candidate: c, score: signals.score, matched: signals.isOwner, signals };
  });
  results.sort((a, b) => b.score - a.score);
  return results;
}

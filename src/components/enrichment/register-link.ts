// K-TRAFFIC-V2-γ · Thin wrapper của parsers/affiliate-network::registerLinkFor.
// D387 · single source at src/lib/parsers/affiliate-network.ts — CẤM tự implement register URL logic.

import { registerLinkFor as _registerLinkFor } from '@/lib/parsers/affiliate-network';

export function getRegisterLink(network: string | null, domain: string): string {
  if (!network || !domain) return '';
  try {
    return _registerLinkFor(network, domain);
  } catch {
    return '';
  }
}

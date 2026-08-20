// K14z-γ-2b · V1 · D148 §4 · TYPE SHARED cho MỌI contract file.
//
// Client-safe · type-only · KHÔNG runtime code · KHÔNG 'server-only'.
// Consumer: auth-contract.ts · aos-sheet/contract.ts · dashboard-contract.ts.
// RULE-3: γ-2a có `ContractEntry` LOCAL trong auth-contract.ts · γ-2b extract
// ra file này để bản 2/3 dùng chung (LUẬT MẸ · bản 2 luôn drift).

export type LockKey = 'authn' | 'ws' | 'role' | 'runtime' | 'deny' | 'ent';
export type MCode = 'M1' | 'M2' | 'M3';

export type ContractEntry = {
  want: string;
  callee: {
    module: string;
    symbol: string;
    signature: string;
    ref: unknown;
  };
  identity: {
    server: 'session-cookie' | 'session-cookie+role-tier' | 'api-key' | 'env-secret' | 'none';
    client: 'none';
  };
  returns: {
    type: string;
    okShape: string;
    failShape: string;
  };
  refuses: Array<{
    when: string;
    status: number;
    error: string;
  }>;
  locks: LockKey[];
  m: { server: MCode; client: MCode };
};

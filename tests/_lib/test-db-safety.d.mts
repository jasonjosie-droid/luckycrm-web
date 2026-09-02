// Type sidecar for test-db-safety.mjs · luật 8e (ARCH §5).

export interface TestDbSafetyResult {
  readonly ok: boolean;
  readonly url?: string;
  readonly reason?: string;
}
export function checkTestDatabaseUrl(env?: NodeJS.ProcessEnv): TestDbSafetyResult;
export function assertSafeTestDatabaseUrl(env?: NodeJS.ProcessEnv, tag?: string): string;

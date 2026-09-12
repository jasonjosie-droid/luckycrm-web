export type FetcherOptions = { signal?: AbortSignal };
export type Fetcher = (domain: string, opts: FetcherOptions) => Promise<Response>;

export type FetchQueueOptions = {
  rpsCap?: number;
  abortSignal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};

export type FetchResult<T = unknown> =
  | { domain: string; ok: true; data: T; status: number }
  | { domain: string; ok: false; error: string; status?: number };

export declare function parseRetryAfter(header: string | null | undefined, now?: number): number | null;

export declare function fetchQueue<T = unknown>(
  domains: string[],
  fetcher: Fetcher,
  opts?: FetchQueueOptions,
): Promise<FetchResult<T>[]>;

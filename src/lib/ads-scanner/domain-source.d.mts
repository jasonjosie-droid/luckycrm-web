export type DomainSource = 'crawl' | 'vision-gemini';
export const DOMAIN_SOURCES: readonly DomainSource[];
export function isDomainSource(v: unknown): v is DomainSource;

// ProxyRotator — port từ cybercoms-crawler v2.1.0 google-ads.js ProxyRotator.
// Round-robin cursor + 5-fail skip. Format input: "ip:port:user:pass" | "user:pass@ip:port" | "http[s]://…".

export class ProxyRotator {
  private proxies: string[];
  private index = 0;
  private failures = new Map<string, number>();

  constructor(proxyList: string[]) {
    this.proxies = proxyList.map(ProxyRotator.normalize).filter((p): p is string => Boolean(p));
  }

  static normalize(raw: string): string | null {
    if (!raw || !raw.trim()) return null;
    const p = raw.trim();
    const parts = p.split(':');
    if (parts.length === 4 && !p.includes('@') && !p.startsWith('http')) {
      return `http://${parts[2]}:${parts[3]}@${parts[0]}:${parts[1]}`;
    }
    if (p.includes('@') && !p.startsWith('http')) return `http://${p}`;
    if (parts.length === 2 && !p.startsWith('http')) return `http://${p}`;
    if (p.startsWith('http')) return p;
    return null;
  }

  next(): string | null {
    if (!this.proxies.length) return null;
    for (let i = 0; i < this.proxies.length; i++) {
      const idx = this.index % this.proxies.length;
      this.index++;
      const proxy = this.proxies[idx];
      if ((this.failures.get(proxy) || 0) < 5) return proxy;
    }
    this.failures.clear();
    const proxy = this.proxies[this.index % this.proxies.length];
    this.index++;
    return proxy;
  }

  markFail(proxy: string): void {
    this.failures.set(proxy, (this.failures.get(proxy) || 0) + 1);
  }

  markOk(proxy: string): void {
    this.failures.delete(proxy);
  }

  count(): number {
    return this.proxies.length;
  }
}

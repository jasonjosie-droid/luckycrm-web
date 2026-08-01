// TM symbol picker + brand uppercase transform. Port từ LuckyAds lib/campaign-template.js.

export function pickTmSymbol(): '®' | '™' {
  return Math.random() < 0.5 ? '®' : '™';
}

export function applyTmSymbolToText(text: string, brand: string, symbol: '®' | '™'): string {
  if (!text || !brand) return text;
  // Chỉ append symbol khi brand xuất hiện standalone (không đã có ®/™ liền kề).
  const re = new RegExp(`\\b${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b(?!\\s*[®™])`, 'g');
  return text.replace(re, `${brand} ${symbol}`);
}

// Uppercase brand token trong text (chỉ chữ brand, không lạm dụng).
export function uppercaseBrandInText(text: string, brand: string): string {
  if (!text || !brand) return text;
  const re = new RegExp(`\\b${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
  return text.replace(re, brand.toUpperCase());
}

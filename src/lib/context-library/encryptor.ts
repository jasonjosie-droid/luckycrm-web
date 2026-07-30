// Context Library — Encryption strategy dispatcher.
// v0.1.0 (2026-07-30) — 1 gateway thay vì hardcode encrypt scattered.
//
// Usage: dùng field's encryption tag → pick strategy.
//   const field = registry.getField('AiKey', 'keyEnc');
//   if (field?.encryption) {
//     const stored = Encryptor.encrypt(field.encryption, plaintext);
//   }
//
// Add strategy mới: implement Strategy interface + register.

import type { EncryptionTag } from './types';
import { encryptKey as aesEncrypt, decryptKey as aesDecrypt } from '@/lib/ai/key-encryptor';

interface EncryptionStrategy {
  encrypt(plaintext: string): string;
  decrypt(stored: string): string;
  preview?(stored: string): string;
}

const strategies = new Map<EncryptionTag, EncryptionStrategy>();

// none: identity passthrough (default).
strategies.set('none', {
  encrypt: (p) => p,
  decrypt: (s) => s,
});

// aes-256-gcm: reuse existing key-encryptor.
strategies.set('aes-256-gcm', {
  encrypt: aesEncrypt,
  decrypt: aesDecrypt,
  preview: (s) => {
    try {
      const dec = aesDecrypt(s);
      return dec.length > 4 ? `••••${dec.slice(-4)}` : '••••';
    } catch {
      return '••••';
    }
  },
});

// redact-in-log: plain DB, mask in log/export.
strategies.set('redact-in-log', {
  encrypt: (p) => p,
  decrypt: (s) => s,
  preview: () => '<redacted>',
});

// pii-mask: partial mask (VD card last4).
strategies.set('pii-mask', {
  encrypt: (p) => p,
  decrypt: (s) => s,
  preview: (s) => {
    if (s.length <= 4) return '••••';
    return `••••${s.slice(-4)}`;
  },
});

// argon2id-hash: one-way. `decrypt` throws — password KHÔNG được decrypt.
// Placeholder cho tương lai — hiện chưa dùng.
strategies.set('argon2id-hash', {
  encrypt: () => {
    throw new Error('argon2id-hash strategy not yet implemented. Use bcrypt/argon2 lib khi cần.');
  },
  decrypt: () => {
    throw new Error('one-way hash cannot be decrypted');
  },
});

export const Encryptor = {
  encrypt(tag: EncryptionTag, plaintext: string): string {
    const s = strategies.get(tag);
    if (!s) throw new Error(`unknown encryption tag: ${tag}`);
    return s.encrypt(plaintext);
  },
  decrypt(tag: EncryptionTag, stored: string): string {
    const s = strategies.get(tag);
    if (!s) throw new Error(`unknown encryption tag: ${tag}`);
    return s.decrypt(stored);
  },
  preview(tag: EncryptionTag, stored: string): string {
    const s = strategies.get(tag);
    if (!s || !s.preview) return stored;
    return s.preview(stored);
  },
};

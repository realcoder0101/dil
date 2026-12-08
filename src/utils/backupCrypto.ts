/**
 * Deterministic checksum verification & optional AES-GCM password-protected JSON export/import.
 */

export function computeBundleChecksum(payloadWithoutChecksum: unknown): string {
  const str = JSON.stringify(payloadWithoutChecksum);
  // Fast deterministic 32-bit FNV-1a hex + length fingerprint (sync, works everywhere offline)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fnv-${part1}${part2}-${str.length}`;
}

export function verifyBundleChecksum(parsed: Record<string, unknown>): {
  hasChecksum: boolean;
  valid: boolean;
  expected?: string;
  actual?: string;
} {
  if (typeof parsed.checksum !== 'string' || !parsed.checksum.trim()) {
    return { hasChecksum: false, valid: true };
  }
  const copy = { ...parsed };
  delete copy.checksum;
  const actual = computeBundleChecksum(copy);
  return {
    hasChecksum: true,
    valid: actual === parsed.checksum,
    expected: parsed.checksum,
    actual,
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedDilciBackup {
  dilciEncryptedBackup: 1;
  algorithm: 'AES-GCM-PBKDF2';
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
}

export async function encryptBackupJson(
  plainJson: string,
  password: string
): Promise<EncryptedDilciBackup> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const encoded = new TextEncoder().encode(plainJson);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoded
  );
  return {
    dilciEncryptedBackup: 1,
    algorithm: 'AES-GCM-PBKDF2',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    exportedAt: new Date().toISOString(),
  };
}

export async function decryptBackupJson(
  envelope: EncryptedDilciBackup,
  password: string
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const key = await deriveAesKey(password, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    ciphertext as unknown as BufferSource
  );
  return new TextDecoder().decode(plainBuf);
}

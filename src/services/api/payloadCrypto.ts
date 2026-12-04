/** Same AES-256-GCM envelope as the API: {"payload": base64(iv || ciphertext || tag)}. */

import 'react-native-get-random-values';
import { gcm } from '@noble/ciphers/aes.js';
import { randomBytes } from '@noble/ciphers/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';

declare const process: { env: { API_DATA_ENCRYPT?: string; API_SECRET_KEY?: string } };

/** From `.env.dev` / `.env.prod` via babel inline. Never hardcode the secret here. */
const secret = process.env.API_SECRET_KEY || '';

export const apiEncryptionEnabled =
  process.env.API_DATA_ENCRYPT === 'true' && secret.length > 0;

let cachedKey: Uint8Array | null = null;

function key(): Uint8Array {
  cachedKey ??= sha256(utf8ToBytes(secret));
  return cachedKey;
}

/** Standard Base64 alphabet (RFC 4648) — not a secret, must match the API. */
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = index + 1 < bytes.length ? bytes[index + 1] : 0;
    const third = index + 2 < bytes.length ? bytes[index + 2] : 0;
    const packed = (first << 16) | (second << 8) | third;
    result += BASE64[(packed >> 18) & 63];
    result += BASE64[(packed >> 12) & 63];
    result += index + 1 < bytes.length ? BASE64[(packed >> 6) & 63] : '=';
    result += index + 2 < bytes.length ? BASE64[packed & 63] : '=';
  }
  return result;
}

function base64ToBytes(value: string): Uint8Array {
  const clean = value.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let offset = 0;
  for (let index = 0; index < clean.length; index += 4) {
    const packed =
      (BASE64.indexOf(clean[index]) << 18) |
      (BASE64.indexOf(clean[index + 1]) << 12) |
      ((index + 2 < clean.length ? BASE64.indexOf(clean[index + 2]) : 0) << 6) |
      (index + 3 < clean.length ? BASE64.indexOf(clean[index + 3]) : 0);
    out[offset] = (packed >> 16) & 255;
    offset += 1;
    if (index + 2 < clean.length) {
      out[offset] = (packed >> 8) & 255;
      offset += 1;
    }
    if (index + 3 < clean.length) {
      out[offset] = packed & 255;
      offset += 1;
    }
  }
  return out;
}

function bytesToString(bytes: Uint8Array): string {
  let result = '';
  for (let index = 0; index < bytes.length; ) {
    const byte = bytes[index];
    if (byte < 0x80) {
      result += String.fromCharCode(byte);
      index += 1;
    } else if (byte < 0xe0) {
      result += String.fromCharCode(((byte & 0x1f) << 6) | (bytes[index + 1] & 0x3f));
      index += 2;
    } else if (byte < 0xf0) {
      result += String.fromCharCode(
        ((byte & 0x0f) << 12) | ((bytes[index + 1] & 0x3f) << 6) | (bytes[index + 2] & 0x3f),
      );
      index += 3;
    } else {
      const code =
        ((byte & 0x07) << 18) |
        ((bytes[index + 1] & 0x3f) << 12) |
        ((bytes[index + 2] & 0x3f) << 6) |
        (bytes[index + 3] & 0x3f);
      const shifted = code - 0x10000;
      result += String.fromCharCode(0xd800 + (shifted >> 10), 0xdc00 + (shifted & 0x3ff));
      index += 4;
    }
  }
  return result;
}

export function encryptJson(value: unknown): { payload: string } {
  const iv = randomBytes(12);
  const plaintext = utf8ToBytes(JSON.stringify(value ?? {}));
  const cipher = gcm(key(), iv).encrypt(plaintext);
  const packed = new Uint8Array(iv.length + cipher.length);
  packed.set(iv);
  packed.set(cipher, iv.length);
  return { payload: bytesToBase64(packed) };
}

export function decryptPayload(payload: string): unknown {
  const packed = base64ToBytes(payload);
  const plain = gcm(key(), packed.slice(0, 12)).decrypt(packed.slice(12));
  return JSON.parse(bytesToString(plain));
}

export function encryptBody(value: unknown): string {
  return JSON.stringify(apiEncryptionEnabled ? encryptJson(value) : value);
}

export function encryptedHeaders(headers: Record<string, string> = {}): Record<string, string> {
  return apiEncryptionEnabled ? { ...headers, 'X-Encrypted': 'true' } : headers;
}

export async function readApiJson(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const raw = (await response.json().catch(() => null)) as { payload?: unknown } | null;
  const encrypted = (response.headers.get('x-encrypted') || '').toLowerCase() === 'true';
  if (encrypted && raw && typeof raw.payload === 'string') return decryptPayload(raw.payload);
  return raw;
}

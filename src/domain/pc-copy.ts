// PC copy (ADR 0006): the phone sends its data, encrypted, to an inbox on the Aware server, and the PC
// fetches it from there. The phone gets the inbox token and the encryption key once, by opening the
// pairing link #pair=<token>.<key>; the server only ever sees the token's hash and ciphertext.
// No imports, so Node scripts can run it directly.


export interface Pairing {
  token: string;
  key: string;
}

const PART = /^[\w-]{43}$/; // 32 random bytes in base64url
const FRAGMENT = /^#pair=([\w-]+)\.([\w-]+)$/;

const valid = (token: unknown, key: unknown): token is string => typeof token === "string" && typeof key === "string" && PART.test(token) && PART.test(key);

export function parsePairFragment(hash: string): Pairing | null {
  const [, token, key] = FRAGMENT.exec(hash) ?? [];
  return valid(token, key) && key !== undefined ? { token, key } : null;
}

export const pairFragment = (p: Pairing) => `#pair=${p.token}.${p.key}`;

// A Pairing saved on the device, or null when there's none or it's damaged.
export function parsePairing(text: string | null): Pairing | null {
  if (text === null) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== "object" || raw === null || !("token" in raw) || !("key" in raw)) return null;
    const { token, key } = raw;
    return valid(token, key) && typeof key === "string" ? { token, key } : null;
  } catch {
    return null;
  }
}

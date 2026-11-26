// Restore links (ADR 0003): a Backup encrypted with AES-GCM, uploaded as /restore/<id>.bin, and opened with
// #restore=<id>.<key>. The key exists only in the link's fragment, which browsers never send to a server.
// File format: base64url(iv[12] + ciphertext + tag[16]). Shared by scripts/make-restore.ts and the app.
// No imports, so Node can run it directly.

export interface RestoreLink {
  id: string;
  key: string;
}

const FRAGMENT = /^#restore=([\w-]+)\.([\w-]+)$/;
const IV_BYTES = 12;

export function parseRestoreFragment(hash: string): RestoreLink | null {
  const [, id, key] = FRAGMENT.exec(hash) ?? [];
  return id !== undefined && key !== undefined ? { id, key } : null;
}

export const restoreFragment = (link: RestoreLink) => `#restore=${link.id}.${link.key}`;

function toBase64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

const aesKey = (raw: Uint8Array<ArrayBuffer>, use: "encrypt" | "decrypt") => crypto.subtle.importKey("raw", raw, "AES-GCM", false, [use]);

// A fresh 256-bit key, as text. Also used for the PC copy's pairing (src/domain/pc-copy.ts).
export const newKey = () => toBase64url(random(32));
export const newId = (bytes = 12) => toBase64url(random(bytes));

// Encrypts a Backup's JSON with the given key; a fresh IV every time. Returns the file's text.
export async function encryptWith(json: string, key: string): Promise<string> {
  const iv = random(IV_BYTES);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(fromBase64url(key), "encrypt"), new TextEncoder().encode(json)));
  const file = new Uint8Array(IV_BYTES + sealed.length);
  file.set(iv);
  file.set(sealed, IV_BYTES);
  return toBase64url(file);
}

// Encrypts a Backup's JSON under a fresh key. Returns the link (random id and the key) and the file's text.
export async function encryptBackup(json: string): Promise<{ link: RestoreLink; file: string }> {
  const key = newKey();
  return { link: { id: newId(), key }, file: await encryptWith(json, key) };
}

// The Backup's JSON. Throws when the key is wrong or the file was changed (AES-GCM checks both).
export async function decryptBackup(file: string, key: string): Promise<string> {
  const bytes = fromBase64url(file.trim());
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, IV_BYTES) }, await aesKey(fromBase64url(key), "decrypt"), bytes.slice(IV_BYTES));
  return new TextDecoder().decode(plain);
}

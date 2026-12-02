/** Return a collision-resistant SHA-256 digest for local identifiers and snapshots. */
export async function sha256Hex(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Browser tidak mendukung Web Crypto. Buka REKAPKU melalui HTTPS atau browser modern.");
  }
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createSecureId(): string {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error("Browser tidak mendukung pembuatan ID aman. Gunakan browser modern melalui HTTPS.");
  }
  return globalThis.crypto.randomUUID();
}

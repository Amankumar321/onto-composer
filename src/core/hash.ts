// sha256 via Web Crypto (browser, worker and Node all have it).
import type { AssetRef } from "./schema/common";

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function assetRefOf(bytes: Uint8Array): Promise<AssetRef> {
  return `sha256:${await sha256Hex(bytes)}`;
}

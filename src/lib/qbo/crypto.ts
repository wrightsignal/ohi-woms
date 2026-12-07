import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Encrypts QuickBooks tokens before they're stored (AES-256-GCM).
 * The key is 32 random bytes, base64-encoded, in QBO_TOKEN_KEY. Make one with:
 *   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 * Stored format: "v1.<iv>.<auth tag>.<ciphertext>", each part base64url.
 */

function key(raw = process.env.QBO_TOKEN_KEY): Buffer {
  const bytes = Buffer.from(raw ?? "", "base64");
  if (bytes.length !== 32) throw new Error("QBO_TOKEN_KEY must be 32 bytes, base64-encoded.");
  return bytes;
}

export function encryptToken(plain: string, rawKey?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(rawKey), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptToken(stored: string, rawKey?: string): string {
  const [version, iv, tag, data] = stored.split(".");
  if (version !== "v1" || !iv || !tag || data === undefined) throw new Error("Unrecognized encrypted token.");
  const decipher = createDecipheriv("aes-256-gcm", key(rawKey), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Problem } from "./errors";

/** AES-256-GCM. A changed byte is noticed when it is opened. */
const key = () => (process.env.ENCRYPTION_KEY ? createHash("sha256").update(process.env.ENCRYPTION_KEY).digest() : null);
export const canSeal = () => (process.env.ENCRYPTION_KEY ?? "").length >= 16;
export function seal(text: string) {
  if (!canSeal()) throw new Problem(503, "This server has no ENCRYPTION_KEY, so it can’t keep the keys of WhatsApp.");
  const start = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key()!, start), body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([start, cipher.getAuthTag(), body]).toString("base64");
}
export function open(sealed: string) {
  const bytes = Buffer.from(sealed, "base64"), secret = key(); if (!secret) throw new Problem(503, "The ENCRYPTION_KEY of this server is missing.");
  const cipher = createDecipheriv("aes-256-gcm", secret, bytes.subarray(0, 12)); cipher.setAuthTag(bytes.subarray(12, 28));
  try { return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString("utf8"); } catch { throw new Problem(503, "The ENCRYPTION_KEY of this server was changed. Please connect WhatsApp again."); }
}

import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { VtopIntegrationError } from "./types";

const VERSION = "v1";

function encryptionKey() {
  const encoded = process.env.VTOP_SESSION_ENCRYPTION_KEY?.trim();
  if (!encoded) throw new VtopIntegrationError("NOT_CONFIGURED");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new VtopIntegrationError("NOT_CONFIGURED");
  return key;
}

export function assertVtopEncryptionConfigured() {
  encryptionKey();
}

export function encryptVtopSession(userId: string, plaintext: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(userId, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptVtopSession(userId: string, payload: string) {
  try {
    const [version, ivValue, tagValue, ciphertextValue] = payload.split(".");
    if (version !== VERSION || !ivValue || !tagValue || !ciphertextValue) throw new Error("Invalid payload");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64url"));
    decipher.setAAD(Buffer.from(userId, "utf8"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertextValue, "base64url")), decipher.final()]).toString("utf8");
  } catch (error) {
    if (error instanceof VtopIntegrationError) throw error;
    throw new VtopIntegrationError("INVALID_SESSION");
  }
}

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function encryptionKey(): Buffer {
  const encoded = process.env.OMNI_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(encoded)) {
    throw new Error("OMNI_ENCRYPTION_KEY must be a 64-character hexadecimal key.");
  }
  return Buffer.from(encoded, "hex");
}

/** Encrypt provider keys before they are written to the database. */
export function encryptProviderKey(plainText: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), tag.toString("base64"), encrypted.toString("base64")].join(".");
}

/** Decrypt a provider key only inside a server route immediately before use. */
export function decryptProviderKey(payload: string): string {
  const [version, ivText, tagText, encryptedText] = payload.split(".");
  if (version !== "v1" || !ivText || !tagText || !encryptedText) {
    throw new Error("Stored API key has an unsupported encrypted format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64"));
  decipher.setAuthTag(Buffer.from(tagText, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, "base64")),
    decipher.final()
  ]).toString("utf8");
}

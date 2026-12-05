import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = 'v1';

/**
 * Application-level encryption for sensitive columns (CCCD).
 * Stored format: "v1:<iv b64>:<tag b64>:<ciphertext b64>" (AES-256-GCM, random IV per value).
 * `hash()` is a keyed HMAC used as a blind index, so uniqueness can be enforced without decrypting.
 */
export class FieldCipher {
  private readonly encryptionKey: Buffer;
  private readonly indexKey: Buffer;

  /** Any secret string works; two independent 32-byte keys are derived from it. */
  constructor(secret: string) {
    this.encryptionKey = createHash('sha256').update(`enc:${secret}`).digest();
    this.indexKey = createHash('sha256').update(`idx:${secret}`).digest();
  }

  encrypt(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.encryptionKey, iv, { authTagLength: TAG_BYTES });
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [VERSION, iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join(':');
  }

  /** Throws if the value was tampered with or encrypted with another key. */
  decrypt(stored: string): string {
    const [version, iv, tag, data] = stored.split(':');
    if (version !== VERSION || iv === undefined || tag === undefined || data === undefined) {
      throw new Error('Unsupported encrypted value');
    }
    const decipher = createDecipheriv(ALGORITHM, this.encryptionKey, Buffer.from(iv, 'base64'), { authTagLength: TAG_BYTES });
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  }

  hash(plain: string): string {
    return createHmac('sha256', this.indexKey).update(plain).digest('hex');
  }
}

/** "079204001234" -> "0792 •••• 1234" */
export function maskCitizenId(citizenId: string): string {
  return `${citizenId.slice(0, 4)} •••• ${citizenId.slice(-4)}`;
}

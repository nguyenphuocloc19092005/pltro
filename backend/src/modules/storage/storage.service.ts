import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Storage abstraction (also used as the DI token).
 * Swap LocalStorageService for a Cloudinary/S3 implementation before deploying to Render,
 * whose filesystem is wiped on every deploy/restart.
 */
export abstract class StorageService {
  /** Saves the file and returns its storage key. */
  abstract save(key: string, data: Buffer): Promise<string>;
  abstract read(key: string): Promise<Buffer>;
}

@Injectable()
export class LocalStorageService extends StorageService {
  private readonly root: string;

  constructor(config: ConfigService) {
    super();
    this.root = resolve(config.get<string>('STORAGE_ROOT') ?? join(process.cwd(), 'storage'));
  }

  async save(key: string, data: Buffer): Promise<string> {
    const fullPath = this.resolveKey(key);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, data);
    return key;
  }

  async read(key: string): Promise<Buffer> {
    try {
      return await readFile(this.resolveKey(key));
    } catch {
      throw new NotFoundException('Không tìm thấy file');
    }
  }

  /** Prevents path traversal (e.g. '../../.env'). */
  private resolveKey(key: string): string {
    const fullPath = resolve(this.root, key);
    if (!fullPath.startsWith(this.root + sep)) {
      throw new Error(`Invalid storage key: ${key}`);
    }
    return fullPath;
  }
}

const CLOUDINARY_PREFIX = 'cld:';

/**
 * Cloudinary storage for Render (whose disk is wiped on every restart).
 * Uses the REST upload API directly (no SDK): signed upload as resource_type "raw" so images and PDFs
 * are stored byte-for-byte. The public_id ends with a random UUID, so delivery URLs cannot be guessed;
 * browsers never see them anyway because the API streams files after its own permission checks.
 * Stored key = 'cld:' + secure_url.
 */
@Injectable()
export class CloudinaryStorageService extends StorageService {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly folder: string;

  constructor(config: ConfigService) {
    super();
    this.cloudName = config.getOrThrow<string>('CLOUDINARY_CLOUD_NAME');
    this.apiKey = config.getOrThrow<string>('CLOUDINARY_API_KEY');
    this.apiSecret = config.getOrThrow<string>('CLOUDINARY_API_SECRET');
    this.folder = config.get<string>('CLOUDINARY_FOLDER') ?? 'pltro';
  }

  async save(key: string, data: Buffer): Promise<string> {
    const dot = key.lastIndexOf('.');
    const base = dot > 0 ? key.slice(0, dot) : key;
    const extension = dot > 0 ? key.slice(dot) : '';
    const publicId = `${this.folder}/${base}-${randomUUID()}${extension}`;
    const timestamp = String(Math.floor(Date.now() / 1000));
    // Signature: sha1 of the alphabetically sorted signed params + API secret.
    const signature = createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}${this.apiSecret}`).digest('hex');

    const form = new FormData();
    form.set('file', `data:application/octet-stream;base64,${data.toString('base64')}`);
    form.set('public_id', publicId);
    form.set('timestamp', timestamp);
    form.set('api_key', this.apiKey);
    form.set('signature', signature);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${this.cloudName}/raw/upload`, { method: 'POST', body: form });
    const body: unknown = await response.json().catch(() => null);
    const secureUrl = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)['secure_url'] : undefined;
    if (!response.ok || typeof secureUrl !== 'string') {
      const error = typeof body === 'object' && body !== null ? JSON.stringify((body as Record<string, unknown>)['error']) : '';
      throw new Error(`Cloudinary upload failed (HTTP ${response.status}) ${error}`);
    }
    return `${CLOUDINARY_PREFIX}${secureUrl}`;
  }

  async read(key: string): Promise<Buffer> {
    if (!key.startsWith(CLOUDINARY_PREFIX)) {
      // Files saved on the local disk before switching drivers are gone on Render.
      throw new NotFoundException('Không tìm thấy file');
    }
    const url = key.slice(CLOUDINARY_PREFIX.length);
    if (!url.startsWith(`https://res.cloudinary.com/${this.cloudName}/`)) {
      throw new NotFoundException('Không tìm thấy file');
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new NotFoundException('Không tìm thấy file');
    }
    return Buffer.from(await response.arrayBuffer());
  }
}

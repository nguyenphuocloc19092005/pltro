import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface GeoPoint {
  lat: number;
  lng: number;
}

interface CacheEntry {
  value: GeoPoint | null;
  expiresAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** Nominatim usage policy: max 1 request per second, with an identifying User-Agent. */
const MIN_INTERVAL_MS = 1100;

/** Turns free text ("Quận 7", "gần ĐH Nguyễn Tất Thành") into coordinates via OpenStreetMap Nominatim. */
@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);
  private readonly cache = new Map<string, CacheEntry>();
  private queue: Promise<void> = Promise.resolve();
  private lastCallAt = 0;

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  async geocode(text: string): Promise<GeoPoint | null> {
    const query = this.buildQuery(text);
    const key = query.toLowerCase();
    const cached = this.cache.get(key);
    if (cached !== undefined && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const value = await this.throttled(() => this.request(query));
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  private buildQuery(text: string): string {
    const cleaned = text.replace(/^(gần|ở|tại|khu vực|quanh)\s+/i, '').trim();
    const city = this.config.get<string>('GEOCODE_DEFAULT_CITY') ?? 'Hồ Chí Minh';
    return cleaned.toLowerCase().includes(city.toLowerCase()) ? cleaned : `${cleaned}, ${city}`;
  }

  private async request(query: string): Promise<GeoPoint | null> {
    try {
      const response = await firstValueFrom(
        this.http.get<unknown>('https://nominatim.openstreetmap.org/search', {
          params: { q: query, format: 'jsonv2', limit: 1, countrycodes: 'vn' },
          headers: {
            'User-Agent': this.config.get<string>('NOMINATIM_USER_AGENT') ?? 'PLtro/1.0 (student thesis project)',
            'Accept-Language': 'vi',
          },
          timeout: 4000,
        }),
      );
      const data = response.data;
      if (!Array.isArray(data) || data.length === 0) {
        return null;
      }
      const first: unknown = data[0];
      if (typeof first !== 'object' || first === null) {
        return null;
      }
      const record = first as Record<string, unknown>;
      const lat = Number(record['lat']);
      const lng = Number(record['lon']);
      return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    } catch (error) {
      this.logger.warn(`Geocoding failed for "${query}": ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  /** Serializes calls and spaces them by at least MIN_INTERVAL_MS. */
  private throttled<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const wait = this.lastCallAt + MIN_INTERVAL_MS - Date.now();
      if (wait > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, wait));
      }
      this.lastCallAt = Date.now();
      return task();
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}

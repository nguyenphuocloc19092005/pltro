import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, timeout } from 'rxjs';
import { parseAiChatResult, type AiChatRequestBody, type AiChatResult } from './ai-contract';

const FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 30_000;

/**
 * HTTP client for the FastAPI service with:
 *  - a hard timeout (Axios + RxJS) so a slow LLM never blocks the chat,
 *  - a circuit breaker: after 3 consecutive failures, calls are skipped for 30 s
 *    and the chatbot answers with a fallback immediately instead of waiting for timeouts.
 * Returns null on any failure; callers must handle the fallback.
 */
@Injectable()
export class AiClientService {
  private readonly logger = new Logger(AiClientService.name);
  private consecutiveFailures = 0;
  private circuitOpenUntil = 0;

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  get isAvailable(): boolean {
    return Date.now() >= this.circuitOpenUntil;
  }

  async chat(body: AiChatRequestBody): Promise<AiChatResult | null> {
    if (!this.isAvailable) {
      return null;
    }
    const timeoutMs = Number(this.config.get<string>('AI_TIMEOUT_MS') ?? '10000');
    try {
      const response = await firstValueFrom(
        this.http
          .post<unknown>(`${this.baseUrl()}/chat`, body, {
            headers: { 'X-Internal-Api-Key': this.config.get<string>('AI_SERVICE_API_KEY') ?? '' },
            timeout: timeoutMs,
          })
          .pipe(timeout(timeoutMs + 500)),
      );
      const result = parseAiChatResult(response.data);
      this.consecutiveFailures = 0;
      return result;
    } catch (error) {
      this.recordFailure(error);
      return null;
    }
  }

  private recordFailure(error: unknown): void {
    this.consecutiveFailures += 1;
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    this.logger.warn(`AI service call failed (${this.consecutiveFailures} in a row): ${reason}`);
    if (this.consecutiveFailures >= FAILURE_THRESHOLD) {
      this.circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
      this.consecutiveFailures = 0;
      this.logger.error(`AI service circuit opened for ${CIRCUIT_OPEN_MS / 1000}s`);
    }
  }

  private baseUrl(): string {
    return (this.config.get<string>('AI_SERVICE_URL') ?? 'http://localhost:8000').replace(/\/+$/, '');
  }
}

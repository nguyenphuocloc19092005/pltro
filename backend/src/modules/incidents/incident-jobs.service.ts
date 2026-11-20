import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { LessThan, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Incident } from '../../database/entities';
import { IncidentStatus } from '../../database/enums';

const AUTO_CLOSE_DAYS = 3;

/** Daily 00:20 (Vietnam): RESOLVED incidents the tenant never reviewed are closed after 3 days. */
@Injectable()
export class IncidentJobsService {
  private readonly logger = new Logger(IncidentJobsService.name);

  constructor(@InjectRepository(Incident) private readonly incidents: Repository<Incident>) {}

  @Cron('20 0 * * *', { timeZone: 'Asia/Ho_Chi_Minh', name: 'incidents-auto-close' })
  async autoClose(): Promise<void> {
    try {
      const cutoff = new Date(Date.now() - AUTO_CLOSE_DAYS * 24 * 60 * 60 * 1000);
      const result = await this.incidents.update(
        { status: IncidentStatus.RESOLVED, resolvedAt: LessThan(cutoff) },
        { status: IncidentStatus.CLOSED },
      );
      if ((result.affected ?? 0) > 0) {
        this.logger.log(`Auto-closed ${result.affected} resolved incident(s)`);
      }
    } catch (error) {
      this.logger.error('Incident auto-close failed', error instanceof Error ? error.stack : String(error));
    }
  }
}

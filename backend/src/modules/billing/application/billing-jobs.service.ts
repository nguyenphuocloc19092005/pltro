import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, In, LessThan } from 'typeorm';
import { formatDateVi, formatPeriodVi, todayInVietnam } from '../../../common/utils/date.util';
import { formatVnd } from '../../../common/utils/money.util';
import { Contract, Invoice } from '../../../database/entities';
import { ContractStatus, InvoiceStatus, NotificationRefType, NotificationType } from '../../../database/enums';
import { NotificationsService } from '../../notifications/notifications.service';

/**
 * Daily housekeeping (00:10 Vietnam time, and once at startup so a sleeping Render instance catches up):
 *  - unpaid invoices past their due date become OVERDUE (tenant is notified once, on the transition);
 *  - ACTIVE contracts past their end date become EXPIRED (landlord is notified to extend or terminate).
 */
@Injectable()
export class BillingJobsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BillingJobsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  onApplicationBootstrap(): void {
    void this.runDaily();
  }

  @Cron('10 0 * * *', { timeZone: 'Asia/Ho_Chi_Minh', name: 'billing-daily' })
  async runDaily(): Promise<void> {
    try {
      const overdue = await this.markOverdueInvoices();
      const expired = await this.expireContracts();
      if (overdue + expired > 0) {
        this.logger.log(`Daily job: ${overdue} invoice(s) overdue, ${expired} contract(s) expired`);
      }
    } catch (error) {
      this.logger.error('Daily billing job failed', error instanceof Error ? error.stack : String(error));
    }
  }

  private async markOverdueInvoices(): Promise<number> {
    const today = todayInVietnam();
    const invoices = await this.dataSource.getRepository(Invoice).find({
      where: { status: In([InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID]), dueDate: LessThan(today) },
      relations: { room: true },
    });
    for (const invoice of invoices) {
      // Conditional update: a payment recorded meanwhile wins over the job.
      const result = await this.dataSource
        .getRepository(Invoice)
        .update({ id: invoice.id, status: In([InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID]) }, { status: InvoiceStatus.OVERDUE });
      if (result.affected === 1) {
        await this.notifications.notify({
          userId: invoice.tenantId,
          type: NotificationType.INVOICE_OVERDUE,
          title: `Hóa đơn tháng ${formatPeriodVi(invoice.period)} đã quá hạn`,
          body: `Phòng ${invoice.room.code}: còn ${formatVnd(invoice.totalAmount - invoice.paidAmount)}, hạn ${formatDateVi(invoice.dueDate)}.`,
          refType: NotificationRefType.INVOICE,
          refId: invoice.id,
        });
      }
    }
    return invoices.length;
  }

  private async expireContracts(): Promise<number> {
    const today = todayInVietnam();
    const contracts = await this.dataSource.getRepository(Contract).find({
      where: { status: ContractStatus.ACTIVE, endDate: LessThan(today) },
      relations: { room: true, boardingHouse: true },
    });
    for (const contract of contracts) {
      const result = await this.dataSource
        .getRepository(Contract)
        .update({ id: contract.id, status: ContractStatus.ACTIVE }, { status: ContractStatus.EXPIRED });
      if (result.affected === 1) {
        await this.notifications.notify({
          userId: contract.boardingHouse.landlordId,
          type: NotificationType.CONTRACT_EXPIRING,
          title: `Hợp đồng phòng ${contract.room.code} đã hết hạn`,
          body: `${contract.boardingHouse.name}: hết hạn ngày ${formatDateVi(contract.endDate)}. Gia hạn hoặc thanh lý để tiếp tục lập hóa đơn.`,
          refType: NotificationRefType.CONTRACT,
          refId: contract.id,
        });
      }
    }
    return contracts.length;
  }
}

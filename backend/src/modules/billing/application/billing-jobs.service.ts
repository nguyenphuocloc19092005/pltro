import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Between, DataSource, In, LessThan } from 'typeorm';
import { addDays, formatDateVi, formatPeriodVi, todayInVietnam } from '../../../common/utils/date.util';
import { formatVnd } from '../../../common/utils/money.util';
import { Contract, Invoice } from '../../../database/entities';
import { ContractStatus, InvoiceStatus, NotificationRefType, NotificationType } from '../../../database/enums';
import { NotificationsService } from '../../notifications/notifications.service';

/**
 * Daily housekeeping (00:10 Vietnam time, and once at startup so a sleeping Render instance catches up):
 *  - unpaid invoices past their due date become OVERDUE (tenant is notified once, on the transition);
 *  - ACTIVE contracts past their end date become EXPIRED (landlord is notified to extend or terminate);
 *  - reminders (in-app + email): invoices due within 3 days, contracts ending within 30 and 7 days.
 *    Each reminder is sent once: the notifications table is checked before sending, since this job
 *    also runs on every restart.
 */
const DUE_SOON_DAYS = 3;
const CONTRACT_REMINDER_DAYS = [30, 7] as const;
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
      const dueSoon = await this.remindDueSoonInvoices();
      const expiring = await this.remindExpiringContracts();
      if (overdue + expired + dueSoon + expiring > 0) {
        this.logger.log(
          `Daily job: ${overdue} invoice(s) overdue, ${expired} contract(s) expired, ` +
            `${dueSoon} due-soon reminder(s), ${expiring} contract reminder(s)`,
        );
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

  private async remindDueSoonInvoices(): Promise<number> {
    const today = todayInVietnam();
    const invoices = await this.dataSource.getRepository(Invoice).find({
      where: {
        status: In([InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID]),
        dueDate: Between(today, addDays(today, DUE_SOON_DAYS)),
      },
      relations: { room: true },
    });
    let sent = 0;
    for (const invoice of invoices) {
      const title = `Sắp đến hạn đóng tiền phòng ${invoice.room.code} tháng ${formatPeriodVi(invoice.period)}`;
      if (await this.notifications.alreadySent(invoice.tenantId, NotificationType.INVOICE_DUE_SOON, invoice.id, title)) {
        continue;
      }
      await this.notifications.notify({
        userId: invoice.tenantId,
        type: NotificationType.INVOICE_DUE_SOON,
        title,
        body: `Còn ${formatVnd(invoice.totalAmount - invoice.paidAmount)} cần thanh toán trước ngày ${formatDateVi(invoice.dueDate)}.`,
        refType: NotificationRefType.INVOICE,
        refId: invoice.id,
        emailNote: 'Mở hóa đơn để xem mã QR chuyển khoản. Nếu đã chuyển, bạn có thể bỏ qua email này.',
      });
      sent += 1;
    }
    return sent;
  }

  /** Tells both sides 30 and 7 days before a contract ends, so it can be extended or the room re-listed. */
  private async remindExpiringContracts(): Promise<number> {
    const today = todayInVietnam();
    const contracts = await this.dataSource.getRepository(Contract).find({
      where: {
        status: ContractStatus.ACTIVE,
        endDate: Between(today, addDays(today, CONTRACT_REMINDER_DAYS[0])),
      },
      relations: { room: true, boardingHouse: true },
    });
    let sent = 0;
    for (const contract of contracts) {
      const daysLeft = Math.round(
        (Date.parse(`${contract.endDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
      );
      // The tightest threshold reached: 7 if 7 days or less remain, otherwise 30.
      const threshold = [...CONTRACT_REMINDER_DAYS].reverse().find((days) => daysLeft <= days);
      if (threshold === undefined) {
        continue;
      }
      const recipients = [
        {
          userId: contract.boardingHouse.landlordId,
          title: `Hợp đồng phòng ${contract.room.code} còn dưới ${threshold} ngày`,
          body: `${contract.boardingHouse.name}: hết hạn ngày ${formatDateVi(contract.endDate)}. Liên hệ người thuê để gia hạn hoặc chuẩn bị đăng phòng.`,
        },
        {
          userId: contract.tenantId,
          title: `Hợp đồng thuê phòng ${contract.room.code} còn dưới ${threshold} ngày`,
          body: `Hợp đồng tại ${contract.boardingHouse.name} hết hạn ngày ${formatDateVi(contract.endDate)}. Liên hệ chủ trọ nếu bạn muốn gia hạn.`,
        },
      ];
      for (const recipient of recipients) {
        if (await this.notifications.alreadySent(recipient.userId, NotificationType.CONTRACT_EXPIRING, contract.id, recipient.title)) {
          continue;
        }
        await this.notifications.notify({
          userId: recipient.userId,
          type: NotificationType.CONTRACT_EXPIRING,
          title: recipient.title,
          body: recipient.body,
          refType: NotificationRefType.CONTRACT,
          refId: contract.id,
        });
        sent += 1;
      }
    }
    return sent;
  }
}

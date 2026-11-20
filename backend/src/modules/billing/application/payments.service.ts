import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { formatPeriodVi } from '../../../common/utils/date.util';
import { formatVnd } from '../../../common/utils/money.util';
import { Invoice, Payment } from '../../../database/entities';
import {
  InvoiceStatus,
  NotificationRefType,
  NotificationType,
  PaymentStatus,
  UserRole,
} from '../../../database/enums';
import { NotificationsService } from '../../notifications/notifications.service';
import type { RecordPaymentDto } from '../presentation/dto/billing.dto';

const PAYABLE_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE];

@Injectable()
export class PaymentsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  /** Landlord confirms cash / bank transfer. Supports partial payments; the invoice row is locked to keep totals exact. */
  async recordManualPayment(invoiceId: number, dto: RecordPaymentDto, user: AuthUser): Promise<Invoice> {
    const paidAt = dto.paidOn !== undefined ? new Date(`${dto.paidOn}T12:00:00+07:00`) : new Date();
    if (paidAt.getTime() > Date.now() + 60_000) {
      throw new BadRequestException('Ngày thu tiền không được ở tương lai');
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const invoice = await manager
        .getRepository(Invoice)
        .createQueryBuilder('invoice')
        .innerJoinAndSelect('invoice.boardingHouse', 'house')
        .innerJoinAndSelect('invoice.room', 'room')
        .where('invoice.id = :invoiceId', { invoiceId })
        .setLock('pessimistic_write')
        .getOne();

      if (invoice === null || (user.role !== UserRole.ADMIN && invoice.boardingHouse.landlordId !== user.id)) {
        throw new NotFoundException('Không tìm thấy hóa đơn');
      }
      if (!PAYABLE_STATUSES.includes(invoice.status)) {
        throw new BadRequestException('Hóa đơn không ở trạng thái chờ thanh toán');
      }
      const outstanding = invoice.totalAmount - invoice.paidAmount;
      if (dto.amount > outstanding) {
        throw new BadRequestException(`Số tiền vượt quá số còn phải thu (${formatVnd(outstanding)})`);
      }

      await manager.save(
        manager.create(Payment, {
          invoiceId: invoice.id,
          reservationId: null,
          payerId: invoice.tenantId,
          amount: dto.amount,
          method: dto.method,
          gatewayTxnRef: null,
          status: PaymentStatus.SUCCESS,
          confirmedById: user.id,
          paidAt,
          rawResponse: null,
        }),
      );

      const paidAmount = invoice.paidAmount + dto.amount;
      const fullyPaid = paidAmount === invoice.totalAmount;
      await manager.update(
        Invoice,
        { id: invoice.id },
        {
          paidAmount,
          status: fullyPaid ? InvoiceStatus.PAID : invoice.status === InvoiceStatus.OVERDUE ? InvoiceStatus.OVERDUE : InvoiceStatus.PARTIALLY_PAID,
          paidAt: fullyPaid ? paidAt : null,
        },
      );
      return { ...invoice, paidAmount, fullyPaid };
    });

    await this.notifications.notify({
      userId: updated.tenantId,
      type: NotificationType.PAYMENT_RECEIVED,
      title: updated.fullyPaid
        ? `Đã thanh toán đủ hóa đơn tháng ${formatPeriodVi(updated.period)}`
        : `Chủ trọ đã nhận ${formatVnd(dto.amount)}`,
      body: updated.fullyPaid
        ? `Phòng ${updated.room.code}: ${formatVnd(updated.totalAmount)}. Cảm ơn bạn!`
        : `Phòng ${updated.room.code}: còn lại ${formatVnd(updated.totalAmount - updated.paidAmount)}.`,
      refType: NotificationRefType.INVOICE,
      refId: updated.id,
    });

    const result = await this.dataSource.getRepository(Invoice).findOne({ where: { id: invoiceId }, relations: { room: true } });
    if (result === null) {
      throw new NotFoundException('Không tìm thấy hóa đơn');
    }
    return result;
  }
}

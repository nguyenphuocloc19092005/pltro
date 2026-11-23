import { randomInt } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { formatPeriodVi } from '../../../common/utils/date.util';
import { formatVnd } from '../../../common/utils/money.util';
import { Invoice, Payment } from '../../../database/entities';
import {
  InvoiceStatus,
  NotificationRefType,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../../database/enums';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  buildVnpayPaymentUrl,
  toAsciiOrderInfo,
  verifyVnpayQuery,
  VNPAY_RESPONSE_MESSAGES,
  VNPAY_SANDBOX_URL,
  type VnpayConfig,
} from '../domain/vnpay';
import type { RecordPaymentDto } from '../presentation/dto/billing.dto';

const PAYABLE_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE];
const VNPAY_EXPIRES_MINUTES = 15;

/** Outcome of a VNPAY callback, used for both the browser redirect and the IPN reply. */
export type VnpayOutcome =
  | { kind: 'success'; invoiceId: number }
  | { kind: 'failed'; invoiceId: number; message: string }
  | { kind: 'already-processed'; invoiceId: number; succeeded: boolean }
  | { kind: 'invalid-signature' }
  | { kind: 'not-found' }
  | { kind: 'amount-mismatch' };

interface AppliedPayment {
  invoice: Invoice;
  paidAmount: number;
  fullyPaid: boolean;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly vnpay: VnpayConfig | null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
    config: ConfigService,
  ) {
    const tmnCode = config.get<string>('VNPAY_TMN_CODE') ?? '';
    const hashSecret = config.get<string>('VNPAY_HASH_SECRET') ?? '';
    const returnUrl = config.get<string>('VNPAY_RETURN_URL') ?? '';
    this.vnpay =
      tmnCode !== '' && hashSecret !== '' && returnUrl !== ''
        ? { tmnCode, hashSecret, returnUrl, paymentUrl: config.get<string>('VNPAY_URL') ?? VNPAY_SANDBOX_URL }
        : null;
  }

  get onlinePaymentEnabled(): boolean {
    return this.vnpay !== null;
  }

  // ---------------------------------------------------------------- manual (landlord)

  /** Landlord confirms cash / bank transfer. Supports partial payments; the invoice row is locked to keep totals exact. */
  async recordManualPayment(invoiceId: number, dto: RecordPaymentDto, user: AuthUser): Promise<Invoice> {
    const paidAt = dto.paidOn !== undefined ? new Date(`${dto.paidOn}T12:00:00+07:00`) : new Date();
    if (paidAt.getTime() > Date.now() + 60_000) {
      throw new BadRequestException('Ngày thu tiền không được ở tương lai');
    }

    const applied = await this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, invoiceId);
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
      return this.applyToInvoice(manager, invoice, dto.amount, paidAt);
    });

    await this.notifyTenant(applied, dto.amount, 'Chủ trọ đã nhận');
    return this.reload(invoiceId);
  }

  // ---------------------------------------------------------------- VNPAY (tenant)

  /** Creates a PENDING payment for the outstanding amount and returns the signed VNPAY URL to redirect to. */
  async createVnpayPayment(invoiceId: number, user: AuthUser, ipAddress: string): Promise<{ paymentUrl: string }> {
    if (this.vnpay === null) {
      throw new ServiceUnavailableException('Thanh toán VNPay chưa được cấu hình. Hãy chuyển khoản bằng mã QR trên hóa đơn.');
    }
    const vnpay = this.vnpay;

    const { invoice, payment } = await this.dataSource.transaction(async (manager) => {
      const locked = await this.lockInvoice(manager, invoiceId);
      if (locked === null || locked.tenantId !== user.id) {
        throw new NotFoundException('Không tìm thấy hóa đơn');
      }
      if (!PAYABLE_STATUSES.includes(locked.status)) {
        throw new BadRequestException('Hóa đơn này không còn cần thanh toán');
      }
      const outstanding = locked.totalAmount - locked.paidAmount;
      // Unique per attempt; VNPAY only accepts letters and digits here.
      const txnRef = `INV${locked.id}T${Date.now()}${randomInt(10, 99)}`;
      const saved = await manager.save(
        manager.create(Payment, {
          invoiceId: locked.id,
          reservationId: null,
          payerId: user.id,
          amount: outstanding,
          method: PaymentMethod.VNPAY,
          gatewayTxnRef: txnRef,
          status: PaymentStatus.PENDING,
          confirmedById: null,
          paidAt: null,
          rawResponse: null,
        }),
      );
      return { invoice: locked, payment: saved };
    });

    const paymentUrl = buildVnpayPaymentUrl(vnpay, {
      txnRef: payment.gatewayTxnRef ?? '',
      amount: payment.amount,
      orderInfo: toAsciiOrderInfo(`Thanh toan hoa don ${invoice.code} phong ${invoice.room.code}`),
      ipAddress,
      createdAt: new Date(),
      expiresInMinutes: VNPAY_EXPIRES_MINUTES,
    });
    return { paymentUrl };
  }

  /**
   * Handles both the browser return URL and the server-to-server IPN. Idempotent: whichever arrives
   * first settles the payment, the other one sees "already-processed".
   */
  async handleVnpayCallback(query: Record<string, unknown>): Promise<VnpayOutcome> {
    if (this.vnpay === null) {
      return { kind: 'invalid-signature' };
    }
    const result = verifyVnpayQuery(query, this.vnpay.hashSecret);
    if (!result.valid) {
      this.logger.warn(`VNPAY callback with invalid signature (txnRef=${result.txnRef})`);
      return { kind: 'invalid-signature' };
    }

    const settled = await this.dataSource.transaction(async (manager): Promise<{ outcome: VnpayOutcome; applied: AppliedPayment | null; amount: number }> => {
      const payment = await manager
        .getRepository(Payment)
        .createQueryBuilder('payment')
        .where('payment.method = :method', { method: PaymentMethod.VNPAY })
        .andWhere('payment.gatewayTxnRef = :txnRef', { txnRef: result.txnRef })
        .setLock('pessimistic_write')
        .getOne();
      if (payment === null || payment.invoiceId === null) {
        return { outcome: { kind: 'not-found' }, applied: null, amount: 0 };
      }
      if (payment.status !== PaymentStatus.PENDING) {
        return {
          outcome: { kind: 'already-processed', invoiceId: payment.invoiceId, succeeded: payment.status === PaymentStatus.SUCCESS },
          applied: null,
          amount: 0,
        };
      }
      if (result.amount !== payment.amount) {
        return { outcome: { kind: 'amount-mismatch' }, applied: null, amount: 0 };
      }

      if (!result.success) {
        await manager.update(Payment, { id: payment.id }, { status: PaymentStatus.FAILED, rawResponse: result.raw });
        return {
          outcome: {
            kind: 'failed',
            invoiceId: payment.invoiceId,
            message: VNPAY_RESPONSE_MESSAGES[result.responseCode] ?? `Thanh toán không thành công (mã ${result.responseCode})`,
          },
          applied: null,
          amount: 0,
        };
      }

      const paidAt = new Date();
      await manager.update(Payment, { id: payment.id }, { status: PaymentStatus.SUCCESS, paidAt, rawResponse: result.raw });
      const invoice = await this.lockInvoice(manager, payment.invoiceId);
      if (invoice === null) {
        return { outcome: { kind: 'not-found' }, applied: null, amount: 0 };
      }
      // Money was taken by the bank: always record it, even if the landlord recorded cash meanwhile.
      const applied = await this.applyToInvoice(manager, invoice, payment.amount, paidAt);
      return { outcome: { kind: 'success', invoiceId: invoice.id }, applied, amount: payment.amount };
    });

    if (settled.applied !== null) {
      await this.notifyTenant(settled.applied, settled.amount, 'Đã nhận thanh toán VNPay');
      await this.notifyLandlord(settled.applied, settled.amount);
    }
    return settled.outcome;
  }

  // ---------------------------------------------------------------- shared

  private lockInvoice(manager: EntityManager, invoiceId: number): Promise<Invoice | null> {
    return manager
      .getRepository(Invoice)
      .createQueryBuilder('invoice')
      .innerJoinAndSelect('invoice.boardingHouse', 'house')
      .innerJoinAndSelect('invoice.room', 'room')
      .where('invoice.id = :invoiceId', { invoiceId })
      .setLock('pessimistic_write')
      .getOne();
  }

  /** Adds a payment to a locked invoice. paid_amount is capped at the total (CHECK constraint). */
  private async applyToInvoice(manager: EntityManager, invoice: Invoice, amount: number, paidAt: Date): Promise<AppliedPayment> {
    const paidAmount = Math.min(invoice.totalAmount, invoice.paidAmount + amount);
    const fullyPaid = paidAmount === invoice.totalAmount;
    const status = fullyPaid
      ? InvoiceStatus.PAID
      : invoice.status === InvoiceStatus.OVERDUE
        ? InvoiceStatus.OVERDUE
        : InvoiceStatus.PARTIALLY_PAID;
    await manager.update(Invoice, { id: invoice.id }, { paidAmount, status, paidAt: fullyPaid ? paidAt : null });
    return { invoice, paidAmount, fullyPaid };
  }

  private async notifyTenant(applied: AppliedPayment, amount: number, partialTitle: string): Promise<void> {
    const { invoice, paidAmount, fullyPaid } = applied;
    await this.notifications.notify({
      userId: invoice.tenantId,
      type: NotificationType.PAYMENT_RECEIVED,
      title: fullyPaid
        ? `Đã thanh toán đủ hóa đơn tháng ${formatPeriodVi(invoice.period)}`
        : `${partialTitle} ${formatVnd(amount)}`,
      body: fullyPaid
        ? `Phòng ${invoice.room.code}: ${formatVnd(invoice.totalAmount)}. Cảm ơn bạn!`
        : `Phòng ${invoice.room.code}: còn lại ${formatVnd(invoice.totalAmount - paidAmount)}.`,
      refType: NotificationRefType.INVOICE,
      refId: invoice.id,
    });
  }

  private async notifyLandlord(applied: AppliedPayment, amount: number): Promise<void> {
    const { invoice, fullyPaid } = applied;
    await this.notifications.notify({
      userId: invoice.boardingHouse.landlordId,
      type: NotificationType.PAYMENT_RECEIVED,
      title: `Phòng ${invoice.room.code} đã thanh toán ${formatVnd(amount)} qua VNPay`,
      body: `${invoice.boardingHouse.name}, hóa đơn tháng ${formatPeriodVi(invoice.period)}${fullyPaid ? ' đã thanh toán đủ' : ''}.`,
      refType: NotificationRefType.INVOICE,
      refId: invoice.id,
    });
  }

  private async reload(invoiceId: number): Promise<Invoice> {
    const result = await this.dataSource.getRepository(Invoice).findOne({ where: { id: invoiceId }, relations: { room: true } });
    if (result === null) {
      throw new NotFoundException('Không tìm thấy hóa đơn');
    }
    return result;
  }
}

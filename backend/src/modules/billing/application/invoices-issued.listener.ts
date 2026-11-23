import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { formatDateVi, formatPeriodVi } from '../../../common/utils/date.util';
import { formatVnd } from '../../../common/utils/money.util';
import { Invoice } from '../../../database/entities';
import { NotificationRefType, NotificationType } from '../../../database/enums';
import { NotificationsGateway } from '../../notifications/notifications.gateway';
import { NotificationsService } from '../../notifications/notifications.service';
import { StorageService } from '../../storage/storage.service';
import { INVOICES_ISSUED_EVENT, InvoicesIssuedEvent } from '../events/invoices-issued.event';
import { InvoicePdfService } from '../infrastructure/invoice-pdf.service';

/**
 * Runs after the close-period transaction has committed, so a slow PDF render or a failed
 * notification never rolls back the readings/invoices and never blocks the HTTP response.
 * Each invoice is processed independently: one failure does not stop the others.
 */
@Injectable()
export class InvoicesIssuedListener {
  private readonly logger = new Logger(InvoicesIssuedListener.name);

  constructor(
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    private readonly pdfService: InvoicePdfService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly gateway: NotificationsGateway,
  ) {}

  @OnEvent(INVOICES_ISSUED_EVENT, { async: true, promisify: true })
  async handle(event: InvoicesIssuedEvent): Promise<void> {
    let succeeded = 0;
    const failedInvoiceIds: number[] = [];

    for (const invoiceId of event.invoiceIds) {
      try {
        await this.processInvoice(invoiceId);
        succeeded += 1;
      } catch (error) {
        failedInvoiceIds.push(invoiceId);
        this.logger.error(
          `Failed to process invoice #${invoiceId}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }

    this.gateway.emitBillingCompleted(event.triggeredByUserId, {
      boardingHouseId: event.boardingHouseId,
      period: event.period,
      succeeded,
      failedInvoiceIds,
    });
  }

  private async processInvoice(invoiceId: number): Promise<void> {
    const invoice = await this.invoices.findOne({
      where: { id: invoiceId },
      relations: { items: true, room: true, boardingHouse: true, tenant: true },
    });
    if (invoice === null) {
      throw new Error(`Invoice #${invoiceId} not found`);
    }

    // 1. Render & store the PDF (key is stored in pdf_url; files are served through an authorized endpoint).
    const pdf = await this.pdfService.render(invoice);
    const storageKey = await this.storage.save(`invoices/${invoice.period}/${invoice.code}.pdf`, pdf);
    await this.invoices.update(invoice.id, { pdfUrl: storageKey });

    // 2. Persist + push the notification to the tenant's sockets (room `user:{tenantId}`).
    await this.notifications.notify({
      userId: invoice.tenantId,
      type: NotificationType.INVOICE_ISSUED,
      title: `Hóa đơn tháng ${formatPeriodVi(invoice.period)} - phòng ${invoice.room.code}`,
      body: `Tổng tiền ${formatVnd(invoice.totalAmount)}. Hạn thanh toán ${formatDateVi(invoice.dueDate)}.`,
      refType: NotificationRefType.INVOICE,
      refId: invoice.id,
      attachments: [{ filename: `${invoice.code}.pdf`, content: pdf, contentType: 'application/pdf' }],
      emailNote: 'File PDF hóa đơn có mã QR chuyển khoản được đính kèm trong email này.',
    });
  }
}

import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { Invoice } from '../../../database/entities';
import { InvoiceStatus, UserRole } from '../../../database/enums';
import { StorageService } from '../../storage/storage.service';
import type { ListInvoicesQueryDto } from '../presentation/dto/billing.dto';

export interface InvoiceSummary {
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
}

export interface InvoicePage {
  items: Invoice[];
  total: number;
  page: number;
  limit: number;
  /** Totals over every invoice matching the filters (not only this page). */
  summary: InvoiceSummary;
}

const UNPAID_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE];

export interface InvoicePdfFile {
  fileName: string;
  content: Buffer;
}

/** Read side of billing: every query is scoped to what the caller is allowed to see. */
@Injectable()
export class InvoiceQueryService {
  constructor(
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    private readonly storage: StorageService,
  ) {}

  async list(user: AuthUser, query: ListInvoicesQueryDto): Promise<InvoicePage> {
    const qb = this.invoices
      .createQueryBuilder('invoice')
      .innerJoinAndSelect('invoice.room', 'room')
      .innerJoin('invoice.boardingHouse', 'house')
      .addSelect(['house.id', 'house.name', 'house.payoutBankBin', 'house.payoutAccountNo', 'house.payoutAccountName'])
      .innerJoin('invoice.tenant', 'tenant')
      .addSelect(['tenant.id', 'tenant.fullName', 'tenant.phone']);

    if (user.role === UserRole.TENANT) {
      qb.andWhere('invoice.tenantId = :userId', { userId: user.id });
    } else if (user.role === UserRole.LANDLORD) {
      qb.andWhere('house.landlordId = :userId', { userId: user.id });
    }
    if (query.boardingHouseId !== undefined) {
      qb.andWhere('invoice.boardingHouseId = :houseId', { houseId: query.boardingHouseId });
    }
    if (query.status !== undefined) {
      qb.andWhere('invoice.status = :status', { status: query.status });
    }
    if (query.period !== undefined) {
      qb.andWhere('invoice.period = :period', { period: query.period });
    }
    if (query.unpaid === true) {
      qb.andWhere('invoice.status IN (:...unpaidStatuses)', { unpaidStatuses: UNPAID_STATUSES });
    } else {
      qb.andWhere('invoice.status != :cancelled', { cancelled: InvoiceStatus.CANCELLED });
    }

    const totals = await qb
      .clone()
      .select('COALESCE(SUM(invoice.totalAmount), 0)', 'totalAmount')
      .addSelect('COALESCE(SUM(invoice.paidAmount), 0)', 'paidAmount')
      .orderBy()
      .getRawOne<{ totalAmount: string | number; paidAmount: string | number }>();

    const [items, total] = await qb
      .orderBy('invoice.period', 'DESC')
      .addOrderBy('invoice.dueDate', 'ASC')
      .addOrderBy('invoice.id', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    const totalAmount = Number(totals?.totalAmount ?? 0);
    const paidAmount = Number(totals?.paidAmount ?? 0);
    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      summary: { totalAmount, paidAmount, outstandingAmount: totalAmount - paidAmount },
    };
  }

  async getDetail(invoiceId: number, user: AuthUser): Promise<Invoice> {
    const invoice = await this.invoices.findOne({
      where: { id: invoiceId },
      relations: { items: true, room: true, boardingHouse: true, payments: true },
      order: { items: { sortOrder: 'ASC' } },
    });
    if (invoice === null) {
      throw new NotFoundException('Không tìm thấy hóa đơn');
    }
    this.assertCanView(invoice, user);
    return invoice;
  }

  async getPdf(invoiceId: number, user: AuthUser): Promise<InvoicePdfFile> {
    const invoice = await this.invoices.findOne({ where: { id: invoiceId }, relations: { boardingHouse: true } });
    if (invoice === null) {
      throw new NotFoundException('Không tìm thấy hóa đơn');
    }
    this.assertCanView(invoice, user);
    if (invoice.pdfUrl === null) {
      throw new NotFoundException('File PDF đang được tạo, vui lòng thử lại sau ít giây');
    }
    return { fileName: `${invoice.code}.pdf`, content: await this.storage.read(invoice.pdfUrl) };
  }

  private assertCanView(invoice: Invoice, user: AuthUser): void {
    const allowed =
      user.role === UserRole.ADMIN ||
      (user.role === UserRole.TENANT && invoice.tenantId === user.id) ||
      (user.role === UserRole.LANDLORD && invoice.boardingHouse.landlordId === user.id);
    if (!allowed) {
      throw new ForbiddenException('Bạn không có quyền xem hóa đơn này');
    }
  }
}

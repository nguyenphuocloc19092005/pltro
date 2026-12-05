import { ForbiddenException, Injectable } from '@nestjs/common';
import { Workbook, type Worksheet } from 'exceljs';
import { DataSource, type ObjectLiteral, type SelectQueryBuilder } from 'typeorm';
import { currentPeriodInVietnam, formatDateVi, formatPeriodVi, todayInVietnam } from '../../common/utils/date.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { BoardingHouse, Contract, Invoice } from '../../database/entities';
import { ContractStatus, InvoiceStatus, UserRole } from '../../database/enums';

export interface ReportFile {
  fileName: string;
  content: Buffer;
}

const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  [InvoiceStatus.DRAFT]: 'Nháp',
  [InvoiceStatus.ISSUED]: 'Chưa thanh toán',
  [InvoiceStatus.PARTIALLY_PAID]: 'Trả một phần',
  [InvoiceStatus.PAID]: 'Đã thanh toán',
  [InvoiceStatus.OVERDUE]: 'Quá hạn',
  [InvoiceStatus.CANCELLED]: 'Đã hủy',
};

const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  [ContractStatus.DRAFT]: 'Nháp',
  [ContractStatus.ACTIVE]: 'Đang hiệu lực',
  [ContractStatus.EXPIRED]: 'Hết hạn',
  [ContractStatus.TERMINATED]: 'Đã thanh lý',
};

/** Statuses that count as revenue (cancelled and draft invoices are excluded). */
const BILLED_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID, InvoiceStatus.OVERDUE];
const MONEY_FORMAT = '#,##0 "₫"';
const HEADER_FILL = 'FF0F5C4A';

/** '2026-11', -2 -> '2026-09' */
function shiftPeriod(period: string, months: number): string {
  const [year, month] = period.split('-').map(Number);
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** Makes a safe ASCII file name: 'Nhà trọ An Phú' -> 'nha-tro-an-phu'. */
function slug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function styleHeader(sheet: Worksheet): void {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
  header.alignment = { vertical: 'middle' };
  header.height = 22;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
}

/** Landlord Excel export: revenue by month, invoices and contracts, one sheet each. */
@Injectable()
export class ReportsService {
  constructor(private readonly dataSource: DataSource) {}

  async export(user: AuthUser, houseId: number | undefined, months: number): Promise<ReportFile> {
    const houses = await this.dataSource.getRepository(BoardingHouse).find({
      where: user.role === UserRole.ADMIN ? {} : { landlordId: user.id },
      select: { id: true, name: true },
    });
    const house = houseId !== undefined ? houses.find((item) => item.id === houseId) : undefined;
    if (houseId !== undefined && house === undefined) {
      throw new ForbiddenException('Bạn không quản lý dãy trọ này');
    }

    const toPeriod = currentPeriodInVietnam();
    const fromPeriod = shiftPeriod(toPeriod, -(months - 1));
    const periods = Array.from({ length: months }, (_, index) => shiftPeriod(fromPeriod, index));

    const [invoices, contracts] = await Promise.all([
      this.scope(
        this.dataSource
          .getRepository(Invoice)
          .createQueryBuilder('invoice')
          .innerJoinAndSelect('invoice.boardingHouse', 'house')
          .innerJoinAndSelect('invoice.room', 'room')
          .innerJoinAndSelect('invoice.tenant', 'tenant')
          .withDeleted()
          .where('invoice.period BETWEEN :fromPeriod AND :toPeriod', { fromPeriod, toPeriod })
          .andWhere('invoice.status <> :draft', { draft: InvoiceStatus.DRAFT }),
        user,
        houseId,
      )
        .orderBy('invoice.period', 'DESC')
        .addOrderBy('house.name', 'ASC')
        .addOrderBy('room.code', 'ASC')
        .getMany(),
      this.scope(
        this.dataSource
          .getRepository(Contract)
          .createQueryBuilder('contract')
          .innerJoinAndSelect('contract.boardingHouse', 'house')
          .innerJoinAndSelect('contract.room', 'room')
          .innerJoinAndSelect('contract.tenant', 'tenant')
          .withDeleted()
          .where('contract.status <> :draft', { draft: ContractStatus.DRAFT }),
        user,
        houseId,
      )
        .orderBy('contract.status', 'ASC')
        .addOrderBy('contract.startDate', 'DESC')
        .getMany(),
    ]);

    const workbook = new Workbook();
    workbook.creator = 'PLtro';
    workbook.created = new Date();
    this.revenueSheet(workbook, periods, invoices);
    this.invoiceSheet(workbook, invoices);
    this.contractSheet(workbook, contracts);

    const content = Buffer.from(await workbook.xlsx.writeBuffer());
    const scopeName = house !== undefined ? slug(house.name) : 'tat-ca-day-tro';
    return { fileName: `bao-cao-${scopeName}-${todayInVietnam()}.xlsx`, content };
  }

  private scope<T extends ObjectLiteral>(qb: SelectQueryBuilder<T>, user: AuthUser, houseId: number | undefined): SelectQueryBuilder<T> {
    if (user.role !== UserRole.ADMIN) {
      qb.andWhere('house.landlordId = :landlordId', { landlordId: user.id });
    }
    if (houseId !== undefined) {
      qb.andWhere('house.id = :houseId', { houseId });
    }
    return qb;
  }

  private revenueSheet(workbook: Workbook, periods: string[], invoices: Invoice[]): void {
    const sheet = workbook.addWorksheet('Doanh thu');
    sheet.columns = [
      { header: 'Kỳ', key: 'period', width: 10 },
      { header: 'Số hóa đơn', key: 'count', width: 12 },
      { header: 'Tiền phòng', key: 'rent', width: 16, style: { numFmt: MONEY_FORMAT } },
      { header: 'Điện nước', key: 'utility', width: 16, style: { numFmt: MONEY_FORMAT } },
      { header: 'Dịch vụ', key: 'service', width: 16, style: { numFmt: MONEY_FORMAT } },
      { header: 'Tổng phải thu', key: 'total', width: 18, style: { numFmt: MONEY_FORMAT } },
      { header: 'Đã thu', key: 'paid', width: 18, style: { numFmt: MONEY_FORMAT } },
      { header: 'Còn nợ', key: 'outstanding', width: 18, style: { numFmt: MONEY_FORMAT } },
    ];

    const billed = invoices.filter((invoice) => BILLED_STATUSES.includes(invoice.status));
    const totals = { count: 0, rent: 0, utility: 0, service: 0, total: 0, paid: 0, outstanding: 0 };
    for (const period of periods) {
      const rows = billed.filter((invoice) => invoice.period === period);
      const sum = (pick: (invoice: Invoice) => number): number => rows.reduce((acc, invoice) => acc + pick(invoice), 0);
      const line = {
        count: rows.length,
        rent: sum((invoice) => invoice.rentAmount),
        utility: sum((invoice) => invoice.utilityAmount),
        service: sum((invoice) => invoice.serviceAmount),
        total: sum((invoice) => invoice.totalAmount),
        paid: sum((invoice) => invoice.paidAmount),
        outstanding: sum((invoice) => invoice.totalAmount - invoice.paidAmount),
      };
      sheet.addRow({ period: formatPeriodVi(period), ...line });
      (Object.keys(totals) as Array<keyof typeof totals>).forEach((key) => {
        totals[key] += line[key];
      });
    }
    const totalRow = sheet.addRow({ period: 'Tổng', ...totals });
    totalRow.font = { bold: true };
    totalRow.border = { top: { style: 'thin' } };
    styleHeader(sheet);
  }

  private invoiceSheet(workbook: Workbook, invoices: Invoice[]): void {
    const sheet = workbook.addWorksheet('Hóa đơn');
    sheet.columns = [
      { header: 'Mã hóa đơn', key: 'code', width: 22 },
      { header: 'Kỳ', key: 'period', width: 10 },
      { header: 'Dãy trọ', key: 'house', width: 28 },
      { header: 'Phòng', key: 'room', width: 10 },
      { header: 'Người thuê', key: 'tenant', width: 24 },
      { header: 'Số điện thoại', key: 'phone', width: 15 },
      { header: 'Tiền phòng', key: 'rent', width: 15, style: { numFmt: MONEY_FORMAT } },
      { header: 'Điện nước', key: 'utility', width: 15, style: { numFmt: MONEY_FORMAT } },
      { header: 'Dịch vụ', key: 'service', width: 15, style: { numFmt: MONEY_FORMAT } },
      { header: 'Nợ kỳ trước', key: 'debt', width: 15, style: { numFmt: MONEY_FORMAT } },
      { header: 'Giảm trừ', key: 'discount', width: 15, style: { numFmt: MONEY_FORMAT } },
      { header: 'Tổng cộng', key: 'total', width: 16, style: { numFmt: MONEY_FORMAT } },
      { header: 'Đã thu', key: 'paid', width: 16, style: { numFmt: MONEY_FORMAT } },
      { header: 'Còn nợ', key: 'outstanding', width: 16, style: { numFmt: MONEY_FORMAT } },
      { header: 'Hạn thanh toán', key: 'due', width: 15 },
      { header: 'Trạng thái', key: 'status', width: 16 },
    ];
    for (const invoice of invoices) {
      const row = sheet.addRow({
        code: invoice.code,
        period: formatPeriodVi(invoice.period),
        house: invoice.boardingHouse.name,
        room: invoice.room.code,
        tenant: invoice.tenant.fullName,
        phone: invoice.tenant.phone ?? '',
        rent: invoice.rentAmount,
        utility: invoice.utilityAmount,
        service: invoice.serviceAmount,
        debt: invoice.previousDebt,
        discount: invoice.discountAmount,
        total: invoice.totalAmount,
        paid: invoice.paidAmount,
        outstanding: invoice.status === InvoiceStatus.CANCELLED ? 0 : invoice.totalAmount - invoice.paidAmount,
        due: formatDateVi(invoice.dueDate),
        status: INVOICE_STATUS_LABEL[invoice.status],
      });
      if (invoice.status === InvoiceStatus.OVERDUE) {
        row.getCell('status').font = { bold: true, color: { argb: 'FFB42318' } };
      }
      if (invoice.status === InvoiceStatus.CANCELLED) {
        row.font = { color: { argb: 'FF8A8A8A' } };
      }
    }
    styleHeader(sheet);
  }

  private contractSheet(workbook: Workbook, contracts: Contract[]): void {
    const sheet = workbook.addWorksheet('Hợp đồng');
    sheet.columns = [
      { header: 'Mã hợp đồng', key: 'code', width: 22 },
      { header: 'Dãy trọ', key: 'house', width: 28 },
      { header: 'Phòng', key: 'room', width: 10 },
      { header: 'Người thuê', key: 'tenant', width: 24 },
      { header: 'Số điện thoại', key: 'phone', width: 15 },
      { header: 'Email', key: 'email', width: 28 },
      { header: 'Ngày bắt đầu', key: 'start', width: 14 },
      { header: 'Ngày kết thúc', key: 'end', width: 14 },
      { header: 'Tiền thuê', key: 'rent', width: 15, style: { numFmt: MONEY_FORMAT } },
      { header: 'Tiền cọc', key: 'deposit', width: 15, style: { numFmt: MONEY_FORMAT } },
      { header: 'Số người', key: 'occupants', width: 10 },
      { header: 'Trạng thái', key: 'status', width: 16 },
    ];
    for (const contract of contracts) {
      sheet.addRow({
        code: contract.code,
        house: contract.boardingHouse.name,
        room: contract.room.code,
        tenant: contract.tenant.fullName,
        phone: contract.tenant.phone ?? '',
        email: contract.tenant.email,
        start: formatDateVi(contract.startDate),
        end: formatDateVi(contract.endDate),
        rent: contract.monthlyRent,
        deposit: contract.depositAmount,
        occupants: contract.occupantCount,
        status: CONTRACT_STATUS_LABEL[contract.status],
      });
    }
    styleHeader(sheet);
  }
}

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import PDFDocument from 'pdfkit';
import { toBuffer as qrToBuffer } from 'qrcode';
import { BANK_NAMES } from '../../../common/constants/banks';
import { formatDateVi, formatPeriodVi } from '../../../common/utils/date.util';
import { formatVnd } from '../../../common/utils/money.util';
import type { Invoice } from '../../../database/entities';
import { buildVietQrPayload } from '../domain/vietqr';

interface LoadedFonts {
  regular: Buffer;
  bold: Buffer;
}

interface TableColumn {
  label: string;
  x: number;
  width: number;
  align: 'left' | 'right' | 'center';
}

const PAGE_MARGIN = 40;
const PAGE_BOTTOM = 790;
const TABLE_COLUMNS: TableColumn[] = [
  { label: 'STT', x: 40, width: 30, align: 'center' },
  { label: 'Nội dung', x: 72, width: 233, align: 'left' },
  { label: 'SL', x: 307, width: 55, align: 'right' },
  { label: 'Đơn giá', x: 364, width: 90, align: 'right' },
  { label: 'Thành tiền', x: 456, width: 99, align: 'right' },
];

/**
 * Renders the invoice PDF with pdfkit (no headless browser -> works on Render free tier).
 * The built-in PDF fonts cannot render Vietnamese diacritics, so a TTF font is required:
 * copy C:\Windows\Fonts\arial.ttf and arialbd.ttf into backend/assets/fonts/.
 */
@Injectable()
export class InvoicePdfService {
  private fonts: LoadedFonts | null = null;

  constructor(private readonly config: ConfigService) {}

  /** `invoice` must be loaded with relations: items, room, boardingHouse, tenant. */
  async render(invoice: Invoice): Promise<Buffer> {
    const fonts = await this.loadFonts();
    const qrImage = await this.buildQrImage(invoice);

    return new Promise<Buffer>((resolvePdf, rejectPdf) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: PAGE_MARGIN,
        info: { Title: `Hoa don ${invoice.code}`, Author: 'PLtro' },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolvePdf(Buffer.concat(chunks)));
      doc.on('error', (error: Error) => rejectPdf(error));

      doc.registerFont('regular', fonts.regular);
      doc.registerFont('bold', fonts.bold);

      this.drawHeader(doc, invoice);
      this.drawInfo(doc, invoice);
      this.drawItemsTable(doc, invoice);
      this.drawTotals(doc, invoice);
      this.drawPaymentInfo(doc, invoice, qrImage);

      doc.end();
    });
  }

  private drawHeader(doc: PDFKit.PDFDocument, invoice: Invoice): void {
    const house = invoice.boardingHouse;
    doc.font('bold').fontSize(14).text(house.name.toUpperCase(), PAGE_MARGIN, PAGE_MARGIN);
    doc
      .font('regular')
      .fontSize(10)
      .fillColor('#444444')
      .text([house.addressLine, house.wardName, house.provinceName].filter((part) => part !== '').join(', '));
    doc.fillColor('#000000').moveDown(1.5);
    doc
      .font('bold')
      .fontSize(18)
      .text(`HÓA ĐƠN TIỀN PHÒNG THÁNG ${formatPeriodVi(invoice.period)}`, { align: 'center' });
    doc.font('regular').fontSize(10).text(`Mã hóa đơn: ${invoice.code}`, { align: 'center' });
    doc.moveDown(1.5);
  }

  private drawInfo(doc: PDFKit.PDFDocument, invoice: Invoice): void {
    const top = doc.y;
    const left: Array<[string, string]> = [
      ['Phòng', invoice.room.code],
      ['Người thuê', invoice.tenant.fullName],
      ['Số điện thoại', invoice.tenant.phone ?? '—'],
    ];
    const right: Array<[string, string]> = [
      ['Ngày lập', formatDateVi(invoice.issueDate)],
      ['Hạn thanh toán', formatDateVi(invoice.dueDate)],
      ['Kỳ', formatPeriodVi(invoice.period)],
    ];
    left.forEach(([label, value], index) => this.drawLabelValue(doc, label, value, PAGE_MARGIN, top + index * 18));
    right.forEach(([label, value], index) => this.drawLabelValue(doc, label, value, 320, top + index * 18));
    doc.x = PAGE_MARGIN;
    doc.y = top + left.length * 18 + 16;
  }

  private drawLabelValue(doc: PDFKit.PDFDocument, label: string, value: string, x: number, y: number): void {
    doc.font('regular').fontSize(10).fillColor('#555555').text(`${label}:`, x, y, { width: 95 });
    doc.font('bold').fillColor('#000000').text(value, x + 95, y, { width: 140 });
  }

  private drawItemsTable(doc: PDFKit.PDFDocument, invoice: Invoice): void {
    this.drawTableHeader(doc);

    invoice.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((item, index) => {
        const cells = [
          String(index + 1),
          item.description,
          this.formatQuantity(item.quantity),
          formatVnd(item.unitPrice),
          formatVnd(item.amount),
        ];
        doc.font('regular').fontSize(10);
        const rowHeight = Math.max(20, doc.heightOfString(item.description, { width: TABLE_COLUMNS[1].width }) + 8);
        if (doc.y + rowHeight > PAGE_BOTTOM) {
          doc.addPage();
          this.drawTableHeader(doc);
        }
        const y = doc.y;
        TABLE_COLUMNS.forEach((column, columnIndex) => {
          doc.text(cells[columnIndex], column.x, y + 4, { width: column.width, align: column.align });
        });
        doc
          .moveTo(PAGE_MARGIN, y + rowHeight)
          .lineTo(555, y + rowHeight)
          .strokeColor('#DDDDDD')
          .lineWidth(0.5)
          .stroke();
        doc.y = y + rowHeight;
      });
    doc.x = PAGE_MARGIN;
    doc.moveDown(0.8);
  }

  private drawTableHeader(doc: PDFKit.PDFDocument): void {
    const y = doc.y;
    doc.rect(PAGE_MARGIN, y, 515, 22).fill('#F1F5F9');
    doc.fillColor('#000000').font('bold').fontSize(10);
    TABLE_COLUMNS.forEach((column) => {
      doc.text(column.label, column.x, y + 6, { width: column.width, align: column.align });
    });
    doc.y = y + 22;
  }

  private drawTotals(doc: PDFKit.PDFDocument, invoice: Invoice): void {
    const rows: Array<[string, number]> = [
      ['Tiền phòng', invoice.rentAmount],
      ['Điện nước', invoice.utilityAmount],
      ['Dịch vụ', invoice.serviceAmount],
    ];
    if (invoice.previousDebt > 0) {
      rows.push(['Nợ kỳ trước', invoice.previousDebt]);
    }
    if (invoice.discountAmount > 0) {
      rows.push(['Giảm trừ', -invoice.discountAmount]);
    }
    if (doc.y + rows.length * 16 + 40 > PAGE_BOTTOM) {
      doc.addPage();
    }
    for (const [label, amount] of rows) {
      const y = doc.y;
      doc.font('regular').fontSize(10).text(label, 330, y, { width: 120, align: 'right' });
      doc.text(formatVnd(amount), 456, y, { width: 99, align: 'right' });
      doc.y = y + 16;
    }
    const y = doc.y + 4;
    doc.font('bold').fontSize(13).text('TỔNG CỘNG', 300, y, { width: 150, align: 'right' });
    doc.fillColor('#B91C1C').text(formatVnd(invoice.totalAmount), 430, y, { width: 125, align: 'right' });
    doc.fillColor('#000000');
    doc.x = PAGE_MARGIN;
    doc.y = y + 32;
  }

  private drawPaymentInfo(doc: PDFKit.PDFDocument, invoice: Invoice, qrImage: Buffer | null): void {
    const house = invoice.boardingHouse;
    const QR_SIZE = 120;
    if (doc.y + Math.max(QR_SIZE, 90) + 30 > PAGE_BOTTOM) {
      doc.addPage();
    }
    const top = doc.y;
    const textWidth = qrImage !== null ? 515 - QR_SIZE - 20 : 515;

    doc.font('bold').fontSize(11).text('THÔNG TIN CHUYỂN KHOẢN', PAGE_MARGIN, top, { width: textWidth });
    doc.font('regular').fontSize(10).moveDown(0.3);
    if (house.payoutAccountNo !== null) {
      const bankName = house.payoutBankBin !== null ? (BANK_NAMES[house.payoutBankBin] ?? `BIN ${house.payoutBankBin}`) : '—';
      doc.text(`Ngân hàng: ${bankName}`, { width: textWidth });
      doc.text(`Số tài khoản: ${house.payoutAccountNo}`, { width: textWidth });
      doc.text(`Chủ tài khoản: ${house.payoutAccountName ?? '—'}`, { width: textWidth });
    } else {
      doc.text('Vui lòng thanh toán trực tiếp cho chủ trọ hoặc qua ứng dụng.', { width: textWidth });
    }
    doc.font('bold').text(`Nội dung chuyển khoản: ${invoice.code}`, { width: textWidth });
    if (qrImage !== null) {
      doc.font('regular').fontSize(9).fillColor('#666666').moveDown(0.4);
      doc.text('Quét mã QR bằng ứng dụng ngân hàng: số tiền và nội dung được điền sẵn.', { width: textWidth });
      doc.fillColor('#000000');
      doc.image(qrImage, PAGE_MARGIN + 515 - QR_SIZE, top, { width: QR_SIZE, height: QR_SIZE });
    }

    doc.y = Math.max(doc.y, top + (qrImage !== null ? QR_SIZE : 0)) + 16;
    doc
      .font('regular')
      .fontSize(9)
      .fillColor('#666666')
      .text('Hóa đơn được tạo tự động bởi hệ thống PLtro.', PAGE_MARGIN, doc.y, { width: 515, align: 'center' });
    doc.fillColor('#000000');
  }

  /** VietQR for the outstanding amount; null when the house has no payout account configured. */
  private async buildQrImage(invoice: Invoice): Promise<Buffer | null> {
    const house = invoice.boardingHouse;
    const outstanding = invoice.totalAmount - invoice.paidAmount;
    if (house.payoutBankBin === null || house.payoutAccountNo === null || outstanding <= 0) {
      return null;
    }
    try {
      const payload = buildVietQrPayload({
        bankBin: house.payoutBankBin,
        accountNo: house.payoutAccountNo,
        amount: outstanding,
        description: invoice.code,
      });
      return await qrToBuffer(payload, { errorCorrectionLevel: 'M', margin: 1, width: 360 });
    } catch {
      return null;
    }
  }

  private formatQuantity(quantity: number): string {
    return Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2);
  }

  private async loadFonts(): Promise<LoadedFonts> {
    if (this.fonts !== null) {
      return this.fonts;
    }
    const regularPath = resolve(this.config.get<string>('PDF_FONT_REGULAR') ?? 'assets/fonts/arial.ttf');
    const boldPath = resolve(this.config.get<string>('PDF_FONT_BOLD') ?? 'assets/fonts/arialbd.ttf');
    try {
      const [regular, bold] = await Promise.all([readFile(regularPath), readFile(boldPath)]);
      this.fonts = { regular, bold };
      return this.fonts;
    } catch {
      throw new Error(
        `Missing PDF fonts. Copy a Vietnamese-capable TTF font to ${regularPath} and ${boldPath} ` +
          '(e.g. C:\\Windows\\Fonts\\arial.ttf and arialbd.ttf).',
      );
    }
  }
}

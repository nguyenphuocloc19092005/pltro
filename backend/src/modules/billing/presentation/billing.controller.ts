import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import type { Invoice } from '../../../database/entities';
import { UserRole } from '../../../database/enums';
import { BillingService, type ClosePeriodResult, type ClosingDraftRow } from '../application/billing.service';
import { InvoiceQueryService, type InvoicePage } from '../application/invoice-query.service';
import { PaymentsService } from '../application/payments.service';
import { ClosePeriodDto, ListInvoicesQueryDto, PeriodQueryDto, RecordPaymentDto } from './dto/billing.dto';

@Controller('billing')
export class BillingController {
  constructor(
    private readonly billingService: BillingService,
    private readonly invoiceQueryService: InvoiceQueryService,
    private readonly paymentsService: PaymentsService,
  ) {}

  /** GET /api/billing/boarding-houses/:houseId/closing-draft?period=2026-11 */
  @Roles(UserRole.LANDLORD, UserRole.ADMIN)
  @Get('boarding-houses/:houseId/closing-draft')
  getClosingDraft(
    @Param('houseId', ParseIntPipe) houseId: number,
    @Query() query: PeriodQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ClosingDraftRow[]> {
    return this.billingService.getClosingDraft(houseId, query.period, user);
  }

  /** POST /api/billing/boarding-houses/:houseId/close-period */
  @Roles(UserRole.LANDLORD)
  @Post('boarding-houses/:houseId/close-period')
  closePeriod(
    @Param('houseId', ParseIntPipe) houseId: number,
    @Body() dto: ClosePeriodDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ClosePeriodResult> {
    return this.billingService.closePeriod(houseId, dto, user);
  }

  @Get('invoices')
  listInvoices(@Query() query: ListInvoicesQueryDto, @CurrentUser() user: AuthUser): Promise<InvoicePage> {
    return this.invoiceQueryService.list(user, query);
  }

  @Get('invoices/:id')
  getInvoice(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<Invoice> {
    return this.invoiceQueryService.getDetail(id, user);
  }

  @Get('invoices/:id/pdf')
  async downloadPdf(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<StreamableFile> {
    const file = await this.invoiceQueryService.getPdf(id, user);
    return new StreamableFile(file.content, {
      type: 'application/pdf',
      disposition: `inline; filename="${file.fileName}"`,
      length: file.content.length,
    });
  }

  @Roles(UserRole.LANDLORD, UserRole.ADMIN)
  @Post('invoices/:id/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  resendInvoice(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.billingService.resendInvoice(id, user);
  }

  /** POST /api/billing/invoices/:id/payments — landlord records cash / bank transfer. */
  @Roles(UserRole.LANDLORD, UserRole.ADMIN)
  @Post('invoices/:id/payments')
  recordPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Invoice> {
    return this.paymentsService.recordManualPayment(id, dto, user);
  }
}

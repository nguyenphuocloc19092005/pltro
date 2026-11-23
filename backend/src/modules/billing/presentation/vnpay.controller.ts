import { Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { UserRole } from '../../../database/enums';
import { PaymentsService, type VnpayOutcome } from '../application/payments.service';

/** VNPAY wants an IPv4 address; Express reports '::1' / '::ffff:1.2.3.4' locally. */
function clientIp(req: Request): string {
  const ip = (req.ip ?? '').replace(/^::ffff:/, '');
  return ip === '' || ip === '::1' ? '127.0.0.1' : ip;
}

@Controller()
export class VnpayController {
  private readonly frontendUrl: string;

  constructor(
    private readonly payments: PaymentsService,
    config: ConfigService,
  ) {
    this.frontendUrl = (config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000').split(',')[0].trim().replace(/\/+$/, '');
  }

  /** GET /api/payments/vnpay/status: lets the frontend hide the button when VNPAY is not configured. */
  @Public()
  @Get('payments/vnpay/status')
  status(): { enabled: boolean } {
    return { enabled: this.payments.onlinePaymentEnabled };
  }

  /** POST /api/tenant/invoices/:id/vnpay -> { paymentUrl } to redirect the browser to. */
  @Roles(UserRole.TENANT)
  @Post('tenant/invoices/:id/vnpay')
  @HttpCode(HttpStatus.OK)
  create(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ): Promise<{ paymentUrl: string }> {
    return this.payments.createVnpayPayment(id, user, clientIp(req));
  }

  /** VNPAY redirects the browser here after payment; we settle it and send the tenant back to the invoices page. */
  @Public()
  @Get('payments/vnpay/return')
  async return(@Query() query: Record<string, unknown>, @Res() res: Response): Promise<void> {
    const outcome = await this.payments.handleVnpayCallback(query);
    res.redirect(`${this.frontendUrl}/toi/hoa-don?${this.resultParams(outcome).toString()}`);
  }

  /** Server-to-server notification (needs a public URL, e.g. on Render). Reply format is defined by VNPAY. */
  @Public()
  @Get('payments/vnpay/ipn')
  async ipn(@Query() query: Record<string, unknown>): Promise<{ RspCode: string; Message: string }> {
    const outcome = await this.payments.handleVnpayCallback(query);
    switch (outcome.kind) {
      case 'success':
      case 'failed':
        return { RspCode: '00', Message: 'Confirm Success' };
      case 'already-processed':
        return { RspCode: '02', Message: 'Order already confirmed' };
      case 'not-found':
        return { RspCode: '01', Message: 'Order not found' };
      case 'amount-mismatch':
        return { RspCode: '04', Message: 'Invalid amount' };
      default:
        return { RspCode: '97', Message: 'Invalid signature' };
    }
  }

  private resultParams(outcome: VnpayOutcome): URLSearchParams {
    switch (outcome.kind) {
      case 'success':
        return new URLSearchParams({ vnpay: 'success', invoice: String(outcome.invoiceId) });
      case 'already-processed':
        return new URLSearchParams({ vnpay: outcome.succeeded ? 'success' : 'failed', invoice: String(outcome.invoiceId) });
      case 'failed':
        return new URLSearchParams({ vnpay: 'failed', message: outcome.message });
      default:
        return new URLSearchParams({ vnpay: 'invalid' });
    }
  }
}

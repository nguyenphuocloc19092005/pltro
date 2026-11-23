import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BoardingHouse, Contract, Invoice, InvoiceItem, Payment, Room, UtilityReading } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { BillingJobsService } from './application/billing-jobs.service';
import { BillingService } from './application/billing.service';
import { InvoiceQueryService } from './application/invoice-query.service';
import { InvoicesIssuedListener } from './application/invoices-issued.listener';
import { PaymentsService } from './application/payments.service';
import { InvoicePdfService } from './infrastructure/invoice-pdf.service';
import { BillingController } from './presentation/billing.controller';
import { VnpayController } from './presentation/vnpay.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([BoardingHouse, Room, Contract, UtilityReading, Invoice, InvoiceItem, Payment]),
    NotificationsModule,
    StorageModule,
  ],
  controllers: [BillingController, VnpayController],
  providers: [BillingService, InvoiceQueryService, InvoicePdfService, InvoicesIssuedListener, PaymentsService, BillingJobsService],
})
export class BillingModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Contract, Room, ServiceFee, User } from '../../database/entities';
import { IdentityModule } from '../identity/identity.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LandlordContractsController, TenantContractsController } from './contracts.controller';
import { ContractsService } from './contracts.service';

@Module({
  imports: [TypeOrmModule.forFeature([Contract, Room, ServiceFee, User]), NotificationsModule, IdentityModule],
  controllers: [LandlordContractsController, TenantContractsController],
  providers: [ContractsService],
})
export class ContractsModule {}

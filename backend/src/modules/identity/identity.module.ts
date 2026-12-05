import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Contract, User } from '../../database/entities';
import { StorageModule } from '../storage/storage.module';
import { LandlordTenantIdentityController, TenantIdentityController } from './identity.controller';
import { IdentityService } from './identity.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, Contract]), StorageModule],
  controllers: [TenantIdentityController, LandlordTenantIdentityController],
  providers: [IdentityService],
  exports: [IdentityService],
})
export class IdentityModule {}

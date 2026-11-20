import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BoardingHouse, Contract, RefreshToken, Room, ServiceFee, User } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminListingsService } from './admin-listings.service';
import { AdminController } from './admin.controller';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [TypeOrmModule.forFeature([BoardingHouse, Room, ServiceFee, User, Contract, RefreshToken]), NotificationsModule],
  controllers: [AdminController],
  providers: [AdminListingsService, AdminUsersService],
})
export class AdminModule {}

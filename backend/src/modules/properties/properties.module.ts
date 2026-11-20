import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BoardingHouse, Contract, Room, ServiceFee } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { LandlordPropertiesService } from './landlord-properties.service';
import { LandlordPropertiesController, PublicRoomsController } from './properties.controller';
import { PublicRoomsService } from './public-rooms.service';

@Module({
  imports: [TypeOrmModule.forFeature([BoardingHouse, Room, ServiceFee, Contract]), NotificationsModule],
  controllers: [LandlordPropertiesController, PublicRoomsController],
  providers: [LandlordPropertiesService, PublicRoomsService],
})
export class PropertiesModule {}

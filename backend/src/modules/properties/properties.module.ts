import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BoardingHouse, Contract, Room, RoomReview, ServiceFee } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { LandlordPropertiesService } from './landlord-properties.service';
import { LandlordPropertiesController, PublicRoomsController } from './properties.controller';
import { PublicRoomsService } from './public-rooms.service';
import { LandlordRoomPhotosController, RoomPhotosController } from './room-photos.controller';
import { RoomPhotosService } from './room-photos.service';

@Module({
  imports: [TypeOrmModule.forFeature([BoardingHouse, Room, ServiceFee, Contract, RoomReview]), NotificationsModule, StorageModule],
  controllers: [LandlordPropertiesController, PublicRoomsController, LandlordRoomPhotosController, RoomPhotosController],
  providers: [LandlordPropertiesService, PublicRoomsService, RoomPhotosService],
  exports: [PublicRoomsService],
})
export class PropertiesModule {}

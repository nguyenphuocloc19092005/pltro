import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BoardingHouse, ChatMessage, ChatSession, Room, ServiceFee } from '../../database/entities';
import { AppointmentsModule } from '../appointments/appointments.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiClientService } from './ai-client.service';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
import { GeocodingService } from './geocoding.service';
import { RoomSearchService } from './room-search.service';

@Module({
  imports: [
    HttpModule.register({ maxRedirects: 0 }),
    TypeOrmModule.forFeature([ChatSession, ChatMessage, BoardingHouse, ServiceFee, Room]),
    NotificationsModule,
    AppointmentsModule,
  ],
  controllers: [ChatbotController],
  providers: [ChatbotService, AiClientService, GeocodingService, RoomSearchService],
})
export class ChatbotModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Contract, Incident } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { IncidentJobsService } from './incident-jobs.service';
import { IncidentImagesController, LandlordIncidentsController, TenantIncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

@Module({
  imports: [TypeOrmModule.forFeature([Incident, Contract]), NotificationsModule, StorageModule],
  controllers: [TenantIncidentsController, LandlordIncidentsController, IncidentImagesController],
  providers: [IncidentsService, IncidentJobsService],
})
export class IncidentsModule {}

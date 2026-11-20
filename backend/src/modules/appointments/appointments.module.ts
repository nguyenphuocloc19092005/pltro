import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Appointment, Room } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { AppointmentJobsService } from './appointment-jobs.service';
import {
  LandlordAppointmentsController,
  TenantAppointmentsController,
  ViewingSlotsController,
} from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { ViewingBookingService } from './viewing-booking.service';

@Module({
  imports: [TypeOrmModule.forFeature([Appointment, Room]), NotificationsModule],
  controllers: [ViewingSlotsController, TenantAppointmentsController, LandlordAppointmentsController],
  providers: [ViewingBookingService, AppointmentsService, AppointmentJobsService],
  exports: [ViewingBookingService],
})
export class AppointmentsModule {}

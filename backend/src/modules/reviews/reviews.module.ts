import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Contract, Room, RoomReview } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { LandlordReviewsController, PublicReviewsController, TenantReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [TypeOrmModule.forFeature([RoomReview, Contract, Room]), NotificationsModule],
  controllers: [PublicReviewsController, TenantReviewsController, LandlordReviewsController],
  providers: [ReviewsService],
})
export class ReviewsModule {}

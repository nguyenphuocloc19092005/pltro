import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import { LandlordReviewsQueryDto, ReplyReviewDto, UpsertReviewDto } from './dto/reviews.dto';
import {
  ReviewsService,
  type LandlordReviewView,
  type RoomReviewsView,
  type TenantReviewView,
} from './reviews.service';

/** GET /api/rooms/:id/reviews — public reviews of the room's boarding house. */
@Controller('rooms')
@Public()
export class PublicReviewsController {
  constructor(private readonly service: ReviewsService) {}

  @Get(':id/reviews')
  forRoom(@Param('id', ParseIntPipe) id: number): Promise<RoomReviewsView> {
    return this.service.forRoom(id);
  }
}

/** /api/tenant/reviews — one review per contract. */
@Controller('tenant/reviews')
@Roles(UserRole.TENANT)
export class TenantReviewsController {
  constructor(private readonly service: ReviewsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<TenantReviewView[]> {
    return this.service.listForTenant(user);
  }

  @Put()
  upsert(@Body() dto: UpsertReviewDto, @CurrentUser() user: AuthUser): Promise<TenantReviewView> {
    return this.service.upsert(dto, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.service.removeByTenant(id, user);
  }
}

/** /api/landlord/reviews — reviews of the landlord's houses, with replies. */
@Controller('landlord/reviews')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class LandlordReviewsController {
  constructor(private readonly service: ReviewsService) {}

  @Get()
  list(@Query() query: LandlordReviewsQueryDto, @CurrentUser() user: AuthUser): Promise<LandlordReviewView[]> {
    return this.service.listForLandlord(user, query);
  }

  @Post(':id/reply')
  @HttpCode(HttpStatus.OK)
  reply(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReplyReviewDto,
    @CurrentUser() user: AuthUser,
  ): Promise<LandlordReviewView> {
    return this.service.reply(id, dto, user);
  }
}

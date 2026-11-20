import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import { AppointmentsService, type AppointmentView } from './appointments.service';
import {
  CancelAppointmentDto,
  ConfirmAppointmentDto,
  CreateAppointmentDto,
  LandlordAppointmentsQueryDto,
  RejectAppointmentDto,
  ViewingSlotsQueryDto,
} from './dto/appointments.dto';
import { ViewingBookingService, type ViewingSlotsView } from './viewing-booking.service';

/** GET /api/rooms/:id/viewing-slots?date=YYYY-MM-DD — public free/busy grid for the room page. */
@Controller('rooms')
@Public()
export class ViewingSlotsController {
  constructor(private readonly booking: ViewingBookingService) {}

  @Get(':id/viewing-slots')
  slots(@Param('id', ParseIntPipe) id: number, @Query() query: ViewingSlotsQueryDto): Promise<ViewingSlotsView> {
    return this.booking.getDaySlots(id, query.date);
  }
}

/** /api/tenant/appointments — the tenant's own viewing requests. */
@Controller('tenant/appointments')
@Roles(UserRole.TENANT)
export class TenantAppointmentsController {
  constructor(private readonly service: AppointmentsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<AppointmentView[]> {
    return this.service.listForTenant(user);
  }

  @Post()
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: AuthUser): Promise<AppointmentView> {
    return this.service.createForTenant(dto, user);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelAppointmentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AppointmentView> {
    return this.service.cancelByTenant(id, dto, user);
  }
}

/** /api/landlord/appointments — viewing calendar of the landlord's houses. */
@Controller('landlord/appointments')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class LandlordAppointmentsController {
  constructor(private readonly service: AppointmentsService) {}

  @Get()
  list(@Query() query: LandlordAppointmentsQueryDto, @CurrentUser() user: AuthUser): Promise<AppointmentView[]> {
    return this.service.listForLandlord(user, query);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConfirmAppointmentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AppointmentView> {
    return this.service.confirm(id, dto, user);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectAppointmentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AppointmentView> {
    return this.service.reject(id, dto, user);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<AppointmentView> {
    return this.service.markOutcome(id, 'COMPLETED', user);
  }

  @Post(':id/no-show')
  @HttpCode(HttpStatus.OK)
  noShow(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<AppointmentView> {
    return this.service.markOutcome(id, 'NO_SHOW', user);
  }
}

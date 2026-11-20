import { Controller, Get, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import { DashboardService, type DashboardView } from './dashboard.service';

export class DashboardQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  boardingHouseId?: number;
}

/** GET /api/landlord/dashboard?boardingHouseId= */
@Controller('landlord/dashboard')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get()
  get(@Query() query: DashboardQueryDto, @CurrentUser() user: AuthUser): Promise<DashboardView> {
    return this.service.get(user, query.boardingHouseId);
  }
}

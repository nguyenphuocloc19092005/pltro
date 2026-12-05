import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive, Max, Min } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import { DashboardService, type DashboardView } from './dashboard.service';
import { ReportsService } from './reports.service';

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

export class ExportReportQueryDto extends DashboardQueryDto {
  /** How many months back (including the current one) the revenue and invoice sheets cover. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  months?: number;
}

/** GET /api/landlord/reports/export?boardingHouseId=&months=12 — Excel file (revenue, invoices, contracts). */
@Controller('landlord/reports')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get('export')
  async export(@Query() query: ExportReportQueryDto, @CurrentUser() user: AuthUser): Promise<StreamableFile> {
    const file = await this.service.export(user, query.boardingHouseId, query.months ?? 12);
    return new StreamableFile(file.content, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${file.fileName}"`,
      length: file.content.length,
    });
  }
}

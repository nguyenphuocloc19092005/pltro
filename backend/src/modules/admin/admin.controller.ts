import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import { ReviewListingDto } from '../properties/dto/properties.dto';
import { AdminListingsService, type AdminListingDetail, type AdminListingView } from './admin-listings.service';
import { AdminUsersService, type AdminOverview, type AdminUserPage, type AdminUserView } from './admin-users.service';
import { AdminListingsQueryDto, AdminUsersQueryDto, TakedownListingDto } from './dto/admin.dto';

@Controller('admin')
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(
    private readonly listings: AdminListingsService,
    private readonly users: AdminUsersService,
  ) {}

  @Get('overview')
  overview(): Promise<AdminOverview> {
    return this.users.overview();
  }

  // ---------- listings ----------

  @Get('listings')
  listListings(@Query() query: AdminListingsQueryDto): Promise<AdminListingView[]> {
    return this.listings.list(query);
  }

  @Get('listings/:id')
  getListing(@Param('id', ParseIntPipe) id: number): Promise<AdminListingDetail> {
    return this.listings.get(id);
  }

  @Post('listings/:id/review')
  @HttpCode(HttpStatus.OK)
  review(@Param('id', ParseIntPipe) id: number, @Body() dto: ReviewListingDto): Promise<AdminListingDetail> {
    return this.listings.review(id, dto);
  }

  @Post('listings/:id/takedown')
  @HttpCode(HttpStatus.OK)
  takedown(@Param('id', ParseIntPipe) id: number, @Body() dto: TakedownListingDto): Promise<AdminListingDetail> {
    return this.listings.takedown(id, dto);
  }

  // ---------- users ----------

  @Get('users')
  listUsers(@Query() query: AdminUsersQueryDto): Promise<AdminUserPage> {
    return this.users.list(query);
  }

  @Post('users/:id/lock')
  @HttpCode(HttpStatus.OK)
  lock(@Param('id', ParseIntPipe) id: number, @CurrentUser() admin: AuthUser): Promise<AdminUserView> {
    return this.users.setActive(id, false, admin);
  }

  @Post('users/:id/unlock')
  @HttpCode(HttpStatus.OK)
  unlock(@Param('id', ParseIntPipe) id: number, @CurrentUser() admin: AuthUser): Promise<AdminUserView> {
    return this.users.setActive(id, true, admin);
  }

  @Post('users/:id/verify')
  @HttpCode(HttpStatus.OK)
  verify(@Param('id', ParseIntPipe) id: number, @CurrentUser() admin: AuthUser): Promise<AdminUserView> {
    return this.users.setLandlordVerified(id, true, admin);
  }

  @Post('users/:id/unverify')
  @HttpCode(HttpStatus.OK)
  unverify(@Param('id', ParseIntPipe) id: number, @CurrentUser() admin: AuthUser): Promise<AdminUserView> {
    return this.users.setLandlordVerified(id, false, admin);
  }
}

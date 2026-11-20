import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import type { BoardingHouse, Room, ServiceFee } from '../../database/entities';
import { UserRole } from '../../database/enums';
import {
  CreateBoardingHouseDto,
  CreateRoomDto,
  CreateServiceFeeDto,
  SearchRoomsQueryDto,
  UpdateBoardingHouseDto,
  UpdateRoomDto,
  UpdateServiceFeeDto,
} from './dto/properties.dto';
import {
  LandlordPropertiesService,
  type BoardingHouseDetail,
  type BoardingHouseSummary,
} from './landlord-properties.service';
import { PublicRoomsService, type RoomDetailView, type RoomSearchPage } from './public-rooms.service';

/** /api/landlord/... — landlord (and admin) management of houses, service fees and rooms. */
@Controller('landlord')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class LandlordPropertiesController {
  constructor(private readonly service: LandlordPropertiesService) {}

  @Get('boarding-houses')
  listHouses(@CurrentUser() user: AuthUser): Promise<BoardingHouseSummary[]> {
    return this.service.listHouses(user);
  }

  @Post('boarding-houses')
  createHouse(@Body() dto: CreateBoardingHouseDto, @CurrentUser() user: AuthUser): Promise<BoardingHouse> {
    return this.service.createHouse(dto, user);
  }

  @Get('boarding-houses/:id')
  getHouse(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<BoardingHouseDetail> {
    return this.service.getHouseDetail(id, user);
  }

  @Patch('boarding-houses/:id')
  updateHouse(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBoardingHouseDto,
    @CurrentUser() user: AuthUser,
  ): Promise<BoardingHouse> {
    return this.service.updateHouse(id, dto, user);
  }

  @Delete('boarding-houses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteHouse(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.service.deleteHouse(id, user);
  }

  @Post('boarding-houses/:id/submit')
  @HttpCode(HttpStatus.OK)
  submitListing(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<BoardingHouse> {
    return this.service.submitListing(id, user);
  }

  @Post('boarding-houses/:id/hide')
  @HttpCode(HttpStatus.OK)
  hideListing(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<BoardingHouse> {
    return this.service.hideListing(id, user);
  }

  @Post('boarding-houses/:id/service-fees')
  createFee(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateServiceFeeDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ServiceFee> {
    return this.service.createServiceFee(id, dto, user);
  }

  @Patch('service-fees/:feeId')
  updateFee(
    @Param('feeId', ParseIntPipe) feeId: number,
    @Body() dto: UpdateServiceFeeDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ServiceFee> {
    return this.service.updateServiceFee(feeId, dto, user);
  }

  @Delete('service-fees/:feeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteFee(@Param('feeId', ParseIntPipe) feeId: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.service.deleteServiceFee(feeId, user);
  }

  @Post('boarding-houses/:id/rooms')
  createRoom(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateRoomDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Room> {
    return this.service.createRoom(id, dto, user);
  }

  @Patch('rooms/:roomId')
  updateRoom(
    @Param('roomId', ParseIntPipe) roomId: number,
    @Body() dto: UpdateRoomDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Room> {
    return this.service.updateRoom(roomId, dto, user);
  }

  @Delete('rooms/:roomId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteRoom(@Param('roomId', ParseIntPipe) roomId: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.service.deleteRoom(roomId, user);
  }
}

/** /api/rooms — public search used by the tenant search page. */
@Controller('rooms')
@Public()
export class PublicRoomsController {
  constructor(private readonly service: PublicRoomsService) {}

  @Get('search')
  search(@Query() query: SearchRoomsQueryDto): Promise<RoomSearchPage> {
    return this.service.search(query);
  }

  @Get(':id')
  getRoom(@Param('id', ParseIntPipe) id: number): Promise<RoomDetailView> {
    return this.service.getRoom(id);
  }
}

import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Put } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import type { SavedRoomView } from '../properties/public-rooms.service';
import { FavoritesService } from './favorites.service';

/** /api/tenant/favorites — saved rooms of the logged-in tenant. */
@Controller('tenant/favorites')
@Roles(UserRole.TENANT)
export class FavoritesController {
  constructor(private readonly service: FavoritesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<SavedRoomView[]> {
    return this.service.list(user);
  }

  /** Room ids only, to draw the heart icons on the search page. */
  @Get('ids')
  ids(@CurrentUser() user: AuthUser): Promise<number[]> {
    return this.service.ids(user);
  }

  @Put(':roomId')
  @HttpCode(HttpStatus.NO_CONTENT)
  add(@Param('roomId', ParseIntPipe) roomId: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.service.add(roomId, user);
  }

  @Delete(':roomId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('roomId', ParseIntPipe) roomId: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.service.remove(roomId, user);
  }
}

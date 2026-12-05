import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Put,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import type { UploadedImage } from '../../common/utils/image.util';
import { UserRole } from '../../database/enums';
import { IdentitySideEnum, UpdateIdentityDto, type IdentitySide } from './dto/identity.dto';
import {
  IdentityService,
  MAX_IDENTITY_PHOTO_BYTES,
  type IdentityStatus,
  type TenantIdentityView,
} from './identity.service';

interface IdentityUploads {
  front?: UploadedImage[];
  back?: UploadedImage[];
}

/** /api/tenant/identity — the tenant's own CCCD. */
@Controller('tenant/identity')
@Roles(UserRole.TENANT)
export class TenantIdentityController {
  constructor(private readonly service: IdentityService) {}

  @Get()
  status(@CurrentUser() user: AuthUser): Promise<IdentityStatus> {
    return this.service.status(user.id);
  }

  /** multipart/form-data: citizenId (text), front (file), back (file). */
  @Put()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'front', maxCount: 1 },
        { name: 'back', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_IDENTITY_PHOTO_BYTES, files: 2 } },
    ),
  )
  update(
    @Body() dto: UpdateIdentityDto,
    @UploadedFiles() files: IdentityUploads | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<IdentityStatus> {
    return this.service.update(user.id, dto.citizenId, { front: files?.front?.[0], back: files?.back?.[0] });
  }

  @Get('images/:side')
  @Header('Cache-Control', 'private, no-store')
  async photo(
    @Param('side', new ParseEnumPipe(IdentitySideEnum)) side: IdentitySide,
    @CurrentUser() user: AuthUser,
  ): Promise<StreamableFile> {
    const { data, mime } = await this.service.ownPhoto(user.id, side);
    return new StreamableFile(data, { type: mime, length: data.length });
  }
}

/** /api/landlord/contracts/:id/tenant-identity — CCCD of the tenant on one of the landlord's contracts. */
@Controller('landlord/contracts/:id/tenant-identity')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class LandlordTenantIdentityController {
  constructor(private readonly service: IdentityService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<TenantIdentityView> {
    return this.service.forContract(id, user);
  }

  @Get('images/:side')
  @Header('Cache-Control', 'private, no-store')
  async photo(
    @Param('id', ParseIntPipe) id: number,
    @Param('side', new ParseEnumPipe(IdentitySideEnum)) side: IdentitySide,
    @CurrentUser() user: AuthUser,
  ): Promise<StreamableFile> {
    const { data, mime } = await this.service.contractPhoto(id, side, user);
    return new StreamableFile(data, { type: mime, length: data.length });
  }
}

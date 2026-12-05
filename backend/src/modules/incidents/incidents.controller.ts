import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import {
  CreateIncidentDto,
  ListIncidentsQueryDto,
  ReviewIncidentDto,
  UpdateIncidentStatusDto,
} from './dto/incidents.dto';
import {
  IncidentsService,
  MAX_IMAGE_BYTES,
  MAX_INCIDENT_IMAGES,
  type IncidentSummary,
  type IncidentView,
} from './incidents.service';
import type { UploadedImage } from '../../common/utils/image.util';

/** /api/tenant/incidents — the tenant reports problems in the room they rent. */
@Controller('tenant/incidents')
@Roles(UserRole.TENANT)
export class TenantIncidentsController {
  constructor(private readonly service: IncidentsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<IncidentView[]> {
    return this.service.listForTenant(user);
  }

  /** multipart/form-data: contractId, title, description, priority + up to 5 `images`. */
  @Post()
  @UseInterceptors(
    FilesInterceptor('images', MAX_INCIDENT_IMAGES, { limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_INCIDENT_IMAGES } }),
  )
  create(
    @Body() dto: CreateIncidentDto,
    @UploadedFiles() files: UploadedImage[] | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<IncidentView> {
    return this.service.create(dto, files ?? [], user);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewIncidentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<IncidentView> {
    return this.service.review(id, dto, user);
  }
}

/** /api/landlord/incidents — incidents of the landlord's houses. */
@Controller('landlord/incidents')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class LandlordIncidentsController {
  constructor(private readonly service: IncidentsService) {}

  @Get()
  list(@Query() query: ListIncidentsQueryDto, @CurrentUser() user: AuthUser): Promise<IncidentView[]> {
    return this.service.listForLandlord(user, query);
  }

  /** Sidebar badge. */
  @Get('summary')
  summary(@CurrentUser() user: AuthUser): Promise<IncidentSummary> {
    return this.service.summary(user);
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIncidentStatusDto,
    @CurrentUser() user: AuthUser,
  ): Promise<IncidentView> {
    return this.service.updateStatus(id, dto, user);
  }
}

/** GET /api/incidents/:id/images/:index — private photo, for the reporter, the landlord or an admin. */
@Controller('incidents')
export class IncidentImagesController {
  constructor(private readonly service: IncidentsService) {}

  @Get(':id/images/:index')
  @Header('Cache-Control', 'private, max-age=3600')
  async image(
    @Param('id', ParseIntPipe) id: number,
    @Param('index', ParseIntPipe) index: number,
    @CurrentUser() user: AuthUser,
  ): Promise<StreamableFile> {
    const { data, mime } = await this.service.readImage(id, index, user);
    return new StreamableFile(data, { type: mime, length: data.length });
  }
}

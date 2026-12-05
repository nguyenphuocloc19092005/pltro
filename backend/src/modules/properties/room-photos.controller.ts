import {
  Controller,
  Get,
  Header,
  Param,
  Post,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { UploadedImage } from '../../common/utils/image.util';
import { UserRole } from '../../database/enums';
import { MAX_ROOM_PHOTO_BYTES, MAX_ROOM_PHOTOS_PER_UPLOAD, RoomPhotosService } from './room-photos.service';

/** POST /api/landlord/room-photos — multipart `photos` (up to 10 x 5 MB); returns public URLs for Room.imageUrls. */
@Controller('landlord/room-photos')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class LandlordRoomPhotosController {
  constructor(private readonly service: RoomPhotosService) {}

  @Post()
  @UseInterceptors(
    FilesInterceptor('photos', MAX_ROOM_PHOTOS_PER_UPLOAD, {
      limits: { fileSize: MAX_ROOM_PHOTO_BYTES, files: MAX_ROOM_PHOTOS_PER_UPLOAD },
    }),
  )
  async upload(@UploadedFiles() files: UploadedImage[] | undefined): Promise<{ urls: string[] }> {
    return { urls: await this.service.upload(files ?? []) };
  }
}

/** GET /api/room-photos/:file — public listing photo stored on the local disk. */
@Controller('room-photos')
@Public()
export class RoomPhotosController {
  constructor(private readonly service: RoomPhotosService) {}

  @Get(':file')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async photo(@Param('file') file: string): Promise<StreamableFile> {
    const { data, mime } = await this.service.read(file);
    return new StreamableFile(data, { type: mime, length: data.length });
  }
}

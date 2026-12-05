import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mimeFromKey, sniffImage, type UploadedImage } from '../../common/utils/image.util';
import { StorageService } from '../storage/storage.service';

export const MAX_ROOM_PHOTOS_PER_UPLOAD = 10;
export const MAX_ROOM_PHOTO_BYTES = 5 * 1024 * 1024;

const CLOUDINARY_PREFIX = 'cld:';
const PHOTO_FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/**
 * Public listing photos uploaded by landlords.
 * Local driver: files live under storage/room-photos and are served by GET /api/room-photos/:file.
 * Cloudinary driver: the returned URL is Cloudinary's own delivery URL (no proxying through Render).
 */
@Injectable()
export class RoomPhotosService {
  private readonly publicApiUrl: string;

  constructor(
    private readonly storage: StorageService,
    config: ConfigService,
  ) {
    const port = config.get<string>('PORT') ?? '3001';
    this.publicApiUrl = (config.get<string>('PUBLIC_API_URL') ?? `http://localhost:${port}`).replace(/\/+$/, '');
  }

  async upload(files: UploadedImage[]): Promise<string[]> {
    if (files.length === 0) {
      throw new BadRequestException('Chọn ít nhất 1 ảnh.');
    }
    if (files.length > MAX_ROOM_PHOTOS_PER_UPLOAD) {
      throw new BadRequestException(`Tối đa ${MAX_ROOM_PHOTOS_PER_UPLOAD} ảnh mỗi lần.`);
    }
    const typed = files.map((file) => {
      const type = sniffImage(file.buffer);
      if (type === null) {
        throw new BadRequestException(`Ảnh "${file.originalname}" không hợp lệ. Chỉ nhận JPG, PNG hoặc WEBP.`);
      }
      return { file, type };
    });

    const urls: string[] = [];
    for (const { file, type } of typed) {
      const fileName = `${randomUUID()}.${type.ext}`;
      const key = await this.storage.save(`room-photos/${fileName}`, file.buffer);
      urls.push(
        key.startsWith(CLOUDINARY_PREFIX) ? key.slice(CLOUDINARY_PREFIX.length) : `${this.publicApiUrl}/api/room-photos/${fileName}`,
      );
    }
    return urls;
  }

  async read(fileName: string): Promise<{ data: Buffer; mime: string }> {
    if (!PHOTO_FILE_PATTERN.test(fileName)) {
      throw new NotFoundException('Không tìm thấy ảnh');
    }
    const key = `room-photos/${fileName}`;
    return { data: await this.storage.read(key), mime: mimeFromKey(key) };
  }
}

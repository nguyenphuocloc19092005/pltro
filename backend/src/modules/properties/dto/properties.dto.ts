import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ROOM_AMENITIES, type RoomAmenity } from '../../../database/entities/room.entity';
import { ChargeType, RoomStatus, UtilityType } from '../../../database/enums';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value;

const MAX_VND = 999_999_999_999;

// ---------------------------------------------------------------- boarding houses

export class CreateBoardingHouseDto {
  @Transform(trim)
  @IsString()
  @Length(3, 150)
  name!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(3000)
  description?: string | null;

  /** House number + street, e.g. "48/12 Hoàng Diệu". */
  @Transform(trim)
  @IsString()
  @Length(3, 255)
  addressLine!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  wardName!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  provinceName!: string;

  @Type(() => Number)
  @IsLatitude()
  latitude!: number;

  @Type(() => Number)
  @IsLongitude()
  longitude!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(28)
  billingDay?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(31)
  paymentDueDays?: number;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(5000)
  rules?: string | null;

  /** VietQR bank BIN (6 digits). */
  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_dto: unknown, value: unknown) => value !== null)
  @Matches(/^\d{6}$/, { message: 'Mã BIN ngân hàng gồm 6 chữ số' })
  payoutBankBin?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_dto: unknown, value: unknown) => value !== null)
  @Matches(/^\d{6,20}$/, { message: 'Số tài khoản chỉ gồm 6-20 chữ số' })
  payoutAccountNo?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_dto: unknown, value: unknown) => value !== null)
  @IsString()
  @MaxLength(100)
  payoutAccountName?: string | null;
}

export class UpdateBoardingHouseDto extends PartialType(CreateBoardingHouseDto) {}

// ---------------------------------------------------------------- service fees

export class CreateServiceFeeDto {
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsEnum(ChargeType)
  chargeType!: ChargeType;

  /** Required for METERED, must be empty otherwise (mirrors the DB CHECK constraint). */
  @ValidateIf((dto: CreateServiceFeeDto) => dto.chargeType === ChargeType.METERED)
  @IsEnum(UtilityType, { message: 'Phí tính theo đồng hồ phải chọn Điện hoặc Nước' })
  utilityType?: UtilityType | null;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_VND)
  unitPrice!: number;

  @Transform(trim)
  @IsString()
  @Length(1, 20)
  unit!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateServiceFeeDto extends PartialType(CreateServiceFeeDto) {}

// ---------------------------------------------------------------- rooms

/** Landlords may only toggle these; DEPOSITED / OCCUPIED are driven by reservations and contracts. */
export const LANDLORD_SETTABLE_ROOM_STATUSES = [RoomStatus.AVAILABLE, RoomStatus.MAINTENANCE] as const;

export class CreateRoomDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z0-9.\-]{1,20}$/, { message: 'Mã phòng chỉ gồm chữ, số, dấu chấm, gạch ngang (tối đa 20 ký tự)' })
  code!: string;

  @Type(() => Number)
  @IsInt()
  @Min(-3)
  @Max(100)
  floor!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(9999)
  areaM2!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_VND)
  basePrice!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_VND)
  defaultDeposit!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  maxOccupants!: number;

  @IsArray()
  @ArrayUnique()
  @IsIn(ROOM_AMENITIES, { each: true })
  amenities!: RoomAmenity[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  // require_tld: false accepts photos served by a local backend (http://localhost:3001/api/room-photos/...).
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true, require_tld: false }, { each: true })
  @MaxLength(500, { each: true })
  imageUrls?: string[];

  @IsOptional()
  @IsIn(LANDLORD_SETTABLE_ROOM_STATUSES)
  status?: (typeof LANDLORD_SETTABLE_ROOM_STATUSES)[number];
}

export class UpdateRoomDto extends PartialType(CreateRoomDto) {}

// ---------------------------------------------------------------- admin review

export class ReviewListingDto {
  @IsBoolean()
  approve!: boolean;

  @ValidateIf((dto: ReviewListingDto) => !dto.approve)
  @Transform(trim)
  @IsString()
  @Length(5, 500, { message: 'Nhập lý do từ chối (5-500 ký tự)' })
  reason?: string;
}

// ---------------------------------------------------------------- public search

export const ROOM_SORTS = ['price-asc', 'price-desc', 'newest', 'nearest'] as const;
export type RoomSort = (typeof ROOM_SORTS)[number];

export class SearchRoomsQueryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minArea?: number;

  /** Comma separated: amenities=AIR_CONDITIONER,BALCONY */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',').map((item) => item.trim()).filter((item) => item !== '') : value,
  )
  @IsArray()
  @IsIn(ROOM_AMENITIES, { each: true })
  amenities?: RoomAmenity[];

  /** Reference point for distance / "nearest" sort. */
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @IsIn(ROOM_SORTS)
  sort?: RoomSort;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

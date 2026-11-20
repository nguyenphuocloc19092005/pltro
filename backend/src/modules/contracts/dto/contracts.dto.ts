import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ContractStatus } from '../../../database/enums';

const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const DATE_MESSAGE = 'Ngày phải có dạng YYYY-MM-DD';
const MAX_VND = 999_999_999_999;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class OccupantDto {
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  fullName!: string;

  @IsOptional()
  @Transform(trim)
  @Matches(/^(0|\+84)(3|5|7|8|9)\d{8}$/, { message: 'Số điện thoại người ở cùng không hợp lệ' })
  phone?: string;
}

export class CreateContractDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  roomId!: number;

  /** Tenant must already have an account (found with GET /landlord/tenants/lookup). */
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tenantId!: number;

  @Matches(DATE_REGEX, { message: DATE_MESSAGE })
  startDate!: string;

  @Matches(DATE_REGEX, { message: DATE_MESSAGE })
  endDate!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_VND)
  monthlyRent!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_VND)
  depositAmount!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  occupantCount!: number;

  /** People living with the main tenant (for temporary residence registration). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(19)
  @ValidateNested({ each: true })
  @Type(() => OccupantDto)
  occupants?: OccupantDto[];

  /** Meter indexes at handover = "old index" of the first billing period. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  initElectricIndex!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  initWaterIndex!: number;

  /** true = sign now (room becomes OCCUPIED); false = save as draft. */
  @IsBoolean()
  activate!: boolean;
}

export class ExtendContractDto {
  @Matches(DATE_REGEX, { message: DATE_MESSAGE })
  endDate!: string;
}

export class TerminateContractDto {
  /** Actual move-out date. */
  @Matches(DATE_REGEX, { message: DATE_MESSAGE })
  terminatedOn!: string;

  /** Deposit returned to the tenant (0 = forfeited). */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_VND)
  depositRefunded!: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ListContractsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  houseId?: number;

  @IsOptional()
  @IsEnum(ContractStatus)
  status?: ContractStatus;
}

export class TenantLookupQueryDto {
  /** Exact email or Vietnamese phone number. */
  @Transform(trim)
  @IsString()
  @Length(5, 191)
  q!: string;
}

import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { InvoiceStatus, PaymentMethod } from '../../../../database/enums';

const PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const PERIOD_MESSAGE = 'Kỳ phải có dạng YYYY-MM';
const MAX_METER_INDEX = 99_999_999;

export class MeterInputDto {
  @IsInt()
  @Min(0)
  @Max(MAX_METER_INDEX)
  newIndex!: number;

  @IsOptional()
  @IsBoolean()
  isMeterReplaced?: boolean;

  /** Required when isMeterReplaced = true: last index shown on the OLD meter. */
  @ValidateIf((dto: MeterInputDto) => dto.isMeterReplaced === true)
  @IsInt()
  @Min(0)
  @Max(MAX_METER_INDEX)
  replacedFinalIndex?: number;

  @IsOptional()
  @IsUrl()
  @MaxLength(500)
  photoUrl?: string;
}

export class RoomReadingDto {
  @IsInt()
  @IsPositive()
  roomId!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => MeterInputDto)
  electricity?: MeterInputDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MeterInputDto)
  water?: MeterInputDto;
}

export class ClosePeriodDto {
  @IsString()
  @Matches(PERIOD_REGEX, { message: PERIOD_MESSAGE })
  period!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RoomReadingDto)
  readings!: RoomReadingDto[];
}

export class PeriodQueryDto {
  @IsString()
  @Matches(PERIOD_REGEX, { message: PERIOD_MESSAGE })
  period!: string;
}

export class ListInvoicesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  boardingHouseId?: number;

  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @IsOptional()
  @Matches(PERIOD_REGEX, { message: PERIOD_MESSAGE })
  period?: string;

  /** true = ISSUED, PARTIALLY_PAID and OVERDUE (still money to collect). */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === true || value === 'true')
  @IsBoolean()
  unpaid?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

/** Cash / bank transfer confirmed by the landlord. Online gateway payments are recorded by IPN instead. */
export const MANUAL_PAYMENT_METHODS = [PaymentMethod.CASH, PaymentMethod.BANK_TRANSFER] as const;

export class RecordPaymentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999_999_999_999)
  amount!: number;

  @IsIn(MANUAL_PAYMENT_METHODS)
  method!: (typeof MANUAL_PAYMENT_METHODS)[number];

  /** Date the money was received ('YYYY-MM-DD', Vietnam time). Defaults to now. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày phải có dạng YYYY-MM-DD' })
  paidOn?: string;
}

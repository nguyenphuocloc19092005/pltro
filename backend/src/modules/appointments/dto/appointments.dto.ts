import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsPositive, IsString, Length, Matches, MaxLength } from 'class-validator';

const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** Viewings start on the half hour. */
const TIME_REGEX = /^([01]\d|2[0-3]):(00|30)$/;

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class ViewingSlotsQueryDto {
  @Matches(DATE_REGEX, { message: 'Ngày phải có dạng YYYY-MM-DD' })
  date!: string;
}

export class CreateAppointmentDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  roomId!: number;

  @Matches(DATE_REGEX, { message: 'Ngày phải có dạng YYYY-MM-DD' })
  date!: string;

  @Matches(TIME_REGEX, { message: 'Giờ xem phải tròn 30 phút, ví dụ 09:00 hoặc 09:30' })
  time!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export const LANDLORD_APPOINTMENT_SCOPES = ['pending', 'upcoming', 'past', 'all'] as const;
export type LandlordAppointmentScope = (typeof LANDLORD_APPOINTMENT_SCOPES)[number];

export class LandlordAppointmentsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  boardingHouseId?: number;

  @IsOptional()
  @IsIn(LANDLORD_APPOINTMENT_SCOPES)
  scope?: LandlordAppointmentScope;
}

export class ConfirmAppointmentDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectAppointmentDto {
  @Transform(trim)
  @IsString()
  @Length(3, 500, { message: 'Lý do từ 3 đến 500 ký tự' })
  reason!: string;
}

export class CancelAppointmentDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

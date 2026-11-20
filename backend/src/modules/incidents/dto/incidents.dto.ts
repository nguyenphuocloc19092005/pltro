import { Transform, Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsPositive, IsString, Length, MaxLength } from 'class-validator';
import { IncidentPriority } from '../../../database/enums';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

/** Text fields of the multipart form; images arrive as the `images` file field. */
export class CreateIncidentDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  contractId!: number;

  @Transform(trim)
  @IsString()
  @Length(5, 150, { message: 'Tiêu đề từ 5 đến 150 ký tự' })
  title!: string;

  @Transform(trim)
  @IsString()
  @Length(10, 2000, { message: 'Mô tả từ 10 đến 2000 ký tự' })
  description!: string;

  @IsEnum(IncidentPriority)
  priority!: IncidentPriority;
}

export const INCIDENT_SCOPES = ['active', 'resolved', 'closed', 'all'] as const;
export type IncidentScope = (typeof INCIDENT_SCOPES)[number];

export class ListIncidentsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  boardingHouseId?: number;

  @IsOptional()
  @IsIn(INCIDENT_SCOPES)
  scope?: IncidentScope;
}

export const LANDLORD_INCIDENT_ACTIONS = ['IN_PROGRESS', 'RESOLVED', 'REJECTED'] as const;
export type LandlordIncidentAction = (typeof LANDLORD_INCIDENT_ACTIONS)[number];

export class UpdateIncidentStatusDto {
  @IsIn(LANDLORD_INCIDENT_ACTIONS)
  status!: LandlordIncidentAction;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  response?: string;
}

export class ReviewIncidentDto {
  @IsIn(['CONFIRM', 'REOPEN'])
  action!: 'CONFIRM' | 'REOPEN';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

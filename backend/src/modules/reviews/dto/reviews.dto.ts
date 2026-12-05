import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive, IsString, Length, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class UpsertReviewDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  contractId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @Transform(trim)
  @IsString()
  @Length(10, 1000, { message: 'Nhận xét cần từ 10 đến 1000 ký tự' })
  comment!: string;
}

export class ReplyReviewDto {
  /** Empty string removes the reply. */
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  reply!: string;
}

export class LandlordReviewsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  boardingHouseId?: number;
}

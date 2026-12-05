import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive, IsString, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class StartConversationDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  roomId!: number;
}

export class SendMessageDto {
  @Transform(trim)
  @IsString()
  @Length(1, 2000, { message: 'Tin nhắn từ 1 đến 2000 ký tự' })
  body!: string;
}

export class MessagesQueryDto {
  /** Load messages older than this id (infinite scroll upwards). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  before?: number;
}

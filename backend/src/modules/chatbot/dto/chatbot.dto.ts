import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsPositive, IsString, IsUUID, Length } from 'class-validator';
import type { QuickReplyPayload } from '../../../database/chat-json.types';

const CLIENT_PAYLOADS: QuickReplyPayload[] = ['CONFIRM_BOOKING', 'CANCEL_BOOKING'];

export class SendMessageDto {
  /** Omit on the first message; reuse the sessionId returned by the server afterwards. */
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 1000)
  message!: string;

  /** Set when the user clicks a quick-reply button (handled deterministically, no AI call). */
  @IsOptional()
  @IsIn(CLIENT_PAYLOADS)
  payload?: 'CONFIRM_BOOKING' | 'CANCEL_BOOKING';

  /** Boarding house the user is viewing: its rules & prices are sent to the AI as RAG context. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  boardingHouseId?: number;
}

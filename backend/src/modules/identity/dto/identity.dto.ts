import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';

export const CITIZEN_ID_PATTERN = /^\d{12}$/;
/** Enum-like object for ParseEnumPipe. */
export const IdentitySideEnum = { front: 'front', back: 'back' } as const;
export type IdentitySide = (typeof IdentitySideEnum)[keyof typeof IdentitySideEnum];

export class UpdateIdentityDto {
  /** Optional when only replacing a photo; required the first time. Spaces and dots are ignored. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/[\s.]/g, '') : value))
  @Matches(CITIZEN_ID_PATTERN, { message: 'Số CCCD gồm đúng 12 chữ số' })
  citizenId?: string;
}

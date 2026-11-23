import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { UserRole } from '../../../database/enums';

const normalizeEmail = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trimString = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

/** At least one letter and one digit. */
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).+$/;
/** Vietnamese mobile numbers: 0xxxxxxxxx or +84xxxxxxxxx (prefixes 3,5,7,8,9). */
const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

export const SELF_REGISTER_ROLES = [UserRole.TENANT, UserRole.LANDLORD] as const;
export type SelfRegisterRole = (typeof SELF_REGISTER_ROLES)[number];

export class RegisterDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(191)
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Mật khẩu tối thiểu 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  @Matches(PASSWORD_REGEX, { message: 'Mật khẩu phải có cả chữ và số' })
  password!: string;

  @Transform(trimString)
  @IsString()
  @Length(2, 100)
  fullName!: string;

  @IsOptional()
  @Transform(trimString)
  @Matches(VN_PHONE_REGEX, { message: 'Số điện thoại không hợp lệ' })
  phone?: string;

  /** ADMIN accounts can never be self-registered. */
  @IsIn(SELF_REGISTER_ROLES, { message: 'Vai trò chỉ được là TENANT hoặc LANDLORD' })
  role!: SelfRegisterRole;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'Mật khẩu tối thiểu 8 ký tự' })
  @MaxLength(72)
  @Matches(PASSWORD_REGEX, { message: 'Mật khẩu phải có cả chữ và số' })
  newPassword!: string;
}

export class UpdateProfileDto {
  @Transform(trimString)
  @IsString()
  @Length(2, 100, { message: 'Họ tên từ 2 đến 100 ký tự' })
  fullName!: string;

  /** Empty string or null removes the phone number (IsOptional skips validation for null). */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && value.trim() === '' ? null : trimString({ value })))
  @Matches(VN_PHONE_REGEX, { message: 'Số điện thoại không hợp lệ' })
  phone?: string | null;
}

export class ForgotPasswordDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(191)
  email!: string;
}

export class ResetPasswordDto {
  /** 64 hex characters from the emailed link. */
  @IsString()
  @Matches(/^[a-f0-9]{64}$/, { message: 'Liên kết đặt lại mật khẩu không hợp lệ' })
  token!: string;

  @IsString()
  @MinLength(8, { message: 'Mật khẩu tối thiểu 8 ký tự' })
  @MaxLength(72)
  @Matches(PASSWORD_REGEX, { message: 'Mật khẩu phải có cả chữ và số' })
  newPassword!: string;
}

/** Converts 0xxxxxxxxx to +84xxxxxxxxx so the unique index is not bypassed by formatting. */
export function normalizeVietnamesePhone(phone: string): string {
  return phone.startsWith('0') ? `+84${phone.slice(1)}` : phone;
}

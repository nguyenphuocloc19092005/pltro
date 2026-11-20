import { ValueTransformer } from 'typeorm';

/**
 * VND has no fractional unit, so money is stored as DECIMAL(15,0).
 * mysql2 returns DECIMAL as string; every value up to 15 digits is a safe integer
 * in JS, so converting to number is lossless and keeps arithmetic simple.
 */
export class MoneyTransformer implements ValueTransformer {
  public to(value: number | null | undefined): string | null | undefined {
    if (value === null || value === undefined) {
      return value;
    }
    if (!Number.isSafeInteger(value)) {
      throw new TypeError(`Money must be an integer amount in VND, received: ${String(value)}`);
    }
    return value.toString();
  }

  public from(value: string | null): number | null {
    if (value === null) {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
      throw new TypeError(`Invalid money value read from database: ${value}`);
    }
    return parsed;
  }
}

/**
 * Generic DECIMAL transformer for non-money values (area, coordinates, quantity).
 */
export class DecimalTransformer implements ValueTransformer {
  public to(value: number | null | undefined): string | null | undefined {
    if (value === null || value === undefined) {
      return value;
    }
    if (!Number.isFinite(value)) {
      throw new TypeError(`Decimal value must be finite, received: ${String(value)}`);
    }
    return value.toString();
  }

  public from(value: string | null): number | null {
    if (value === null) {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      throw new TypeError(`Invalid decimal value read from database: ${value}`);
    }
    return parsed;
  }
}

export const moneyTransformer = new MoneyTransformer();
export const decimalTransformer = new DecimalTransformer();
